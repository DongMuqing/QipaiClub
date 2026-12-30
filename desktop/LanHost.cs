using System;
using System.Collections.Generic;
using System.Collections;
using System.IO;
using System.Linq;
using System.Text;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Chuanma {
    // This dedicated LAN port only serves the public game page and its table protocol.
    // It never reaches the model bridge, disk, local profile or credential store.
    internal sealed class LanHost : IDisposable {
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 2097152 };
        readonly SemaphoreSlim slots = new SemaphoreSlim(36);
        readonly SemaphoreSlim wake = new SemaphoreSlim(0,1);
        readonly object gate = new object();
        readonly string key = Guid.NewGuid().ToString("N");
        readonly Queue<object> queue = new Queue<object>();
        readonly Dictionary<int,TaskCompletionSource<string>> pending = new Dictionary<int,TaskCompletionSource<string>>();
        readonly byte[] page = Encoding.UTF8.GetBytes(Encoding.UTF8.GetString(Program.Resource("Game.html")).Replace("/*SERVER*/", "window.chuanmaGuest=true;"));
        TcpListener listener;
        int ticket;
        volatile bool stopped;
        static bool Local(IPAddress ip) {
            if (ip.AddressFamily != AddressFamily.InterNetwork) return false;
            var a=ip.GetAddressBytes();
            return a[0]==10 || a[0]==127 || a[0]==192 && a[1]==168 || a[0]==172 && a[1]>=16 && a[1]<=31;
        }
        static IPEndPoint Address(string address) {
            string[] a = address.Split(':'); IPAddress ip; int port;
            if(a.Length!=2 || !IPAddress.TryParse(a[0],out ip) || ip.ToString()!=a[0] || !Local(ip) || !int.TryParse(a[1],out port) || port<18337 || port>18356) throw new IOException();
            return new IPEndPoint(ip,port);
        }
        public string Start() {
            int port=0;
            for(int i=0;i<20;i++){
                port=Program.SelfTest?18356-i:18337+i;
                var next=new TcpListener(Program.SelfTest?IPAddress.Loopback:IPAddress.Any,port);
                try{next.ExclusiveAddressUse=true;next.Start(36);listener=next;break;}
                catch(SocketException){next.Stop();}
            }
            if(listener==null)throw new IOException("无法开启局域网端口");
            var addresses=new List<string>();
            foreach(var adapter in NetworkInterface.GetAllNetworkInterfaces().OrderByDescending(a=>a.NetworkInterfaceType==NetworkInterfaceType.Wireless80211)){
                if(adapter.OperationalStatus!=OperationalStatus.Up || adapter.NetworkInterfaceType==NetworkInterfaceType.Loopback)continue;
                foreach(var unicast in adapter.GetIPProperties().UnicastAddresses){
                    var addr=unicast.Address;
                    if(!Program.SelfTest&&Local(addr)&&!IPAddress.IsLoopback(addr))addresses.Add(addr.ToString()+":"+port);
                }
            }
            addresses.Add("127.0.0.1:"+port);
            Pump();
            return json.Serialize(new {key,addresses=addresses.Distinct().ToArray()});
        }
        async void Pump(){
            while(!stopped){
                try{
                    var client=await listener.AcceptTcpClientAsync().ConfigureAwait(false);
                    if(!slots.Wait(0)){client.Close();continue;}
                    // Chrome sometimes preconnects without sending headers.
                    // A speculative socket must never block the accept loop.
                    ThreadPool.QueueUserWorkItem(_ => Serve(client));
                }catch(ObjectDisposedException){break;}catch(SocketException){break;}catch(InvalidOperationException){break;}
            }
        }
        static Dictionary<string,string> Headers(Stream stream,out string first){
            var all=new List<byte>();
            while(all.Count<16384){
                int b=stream.ReadByte();if(b<0)throw new IOException();
                all.Add((byte)b);int i=all.Count;
                if(i>=4 && b==10 && all[i-2]==13 && all[i-3]==10 && all[i-4]==13){
                    var lines=Encoding.ASCII.GetString(all.ToArray()).Split(new string[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
                    first=lines[0];var headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
                    foreach(string line in lines.Skip(1)){
                        int colon=line.IndexOf(':');if(colon<=0)throw new IOException();
                        string k=line.Substring(0,colon).Trim();
                        if(headers.ContainsKey(k)&&(k.ToLowerInvariant()=="content-length"||k.ToLowerInvariant()=="host"))throw new IOException();
                        headers[k]=line.Substring(colon+1).Trim();
                    }
                    return headers;
                }
            }
            throw new IOException();
        }
        static string Content(Stream s,Dictionary<string,string> h,int max){
            int n;if(h.ContainsKey("Transfer-Encoding")||!int.TryParse(h["Content-Length"],out n)||n<1||n>max)throw new IOException();
            byte[] data=new byte[n];int i=0;
            while(i<n){int read=s.Read(data,i,n-i);if(read<=0)throw new IOException();i+=read;}
            return Encoding.UTF8.GetString(data);
        }
        static void Write(Stream s,string text){byte[] bytes=Encoding.ASCII.GetBytes(text);s.Write(bytes,0,bytes.Length);}
        static void Reply(Stream s,byte[] payload,bool html){
            Write(s,"HTTP/1.1 200 OK\r\nContent-Type: "+(html?"text/html":"application/json")+"; charset=utf-8\r\nCache-Control: no-store\r\nConnection: close\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nContent-Length: "+payload.Length+"\r\n\r\n");
            s.Write(payload,0,payload.Length);
        }
        async void Serve(TcpClient client){
            int id=0;
            try{
                using(client){
                    if(!Local(((IPEndPoint)client.Client.RemoteEndPoint).Address))return;
                    client.ReceiveTimeout=5000;client.SendTimeout=5000;client.NoDelay=true;
                    using(var stream=new BufferedStream(client.GetStream(),8192)){
                        string first;var h=Headers(stream,out first);var to=Address(h["Host"]);
                        if(!to.Equals(client.Client.LocalEndPoint))return;
                        if(first=="GET / HTTP/1.1"){Reply(stream,page,true);return;}
                        if(first!="POST /table HTTP/1.1"||h["Content-Type"]!="application/json"||h["X-Table-Client"]!="chuanma"||h["Origin"]!="http://"+h["Host"]) {
                            Write(stream,"HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");return;
                        }
                        string body=Content(stream,h,4096);
                        var job=new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
                        lock(gate){
                            if(stopped||queue.Count>=40)return;
                            id=++ticket;pending[id]=job;queue.Enqueue(new {ticket=id,body});
                            if(wake.CurrentCount==0)wake.Release();
                        }
                        if(await Task.WhenAny(job.Task,Task.Delay(5400)).ConfigureAwait(false)==job.Task)
                            Reply(stream,Encoding.UTF8.GetBytes(await job.Task.ConfigureAwait(false)),false);
                    }
                }
            }catch(Exception){/* invalid local requests and disconnected clients are discarded */}
            finally{lock(gate)pending.Remove(id);slots.Release();}
        }
        public async Task<string> Sync(Dictionary<string,object> data){
            if(stopped||key!=(string)data["key"])throw new InvalidOperationException();
            lock(gate){
                foreach(Dictionary<string,object> result in (IEnumerable)data["results"]){
                    int id=(int)result["ticket"];TaskCompletionSource<string> job;
                    if(pending.TryGetValue(id,out job))job.TrySetResult((string)result["body"]);
                }
            }
            await wake.WaitAsync(1100);
            var batch=new List<object>();
            lock(gate){
                while(queue.Count>0&&batch.Count<8)batch.Add(queue.Dequeue());
                if(queue.Count>0&&wake.CurrentCount==0)wake.Release();
            }
            return json.Serialize(batch);
        }
        public void Dispose(){
            stopped=true;if(listener!=null)listener.Stop();
            lock(gate){
                foreach(var job in pending.Values)job.TrySetResult("{\"error\":\"房间已解散\",\"gone\":true}");
                queue.Clear();if(wake.CurrentCount==0)wake.Release();
            }
        }
        public static string Join(string address,string text){
            var dest=Address(address);var body=Encoding.UTF8.GetBytes(text);if(body.Length>4096)throw new IOException();
            using(var client=new TcpClient()){
                client.NoDelay=true;client.SendTimeout=5000;client.ReceiveTimeout=6500;
                if(!client.ConnectAsync(dest.Address,dest.Port).Wait(3500))throw new IOException();
                using(var stream=new BufferedStream(client.GetStream(),8192)){
                    Write(stream,"POST /table HTTP/1.1\r\nHost: "+dest+"\r\nOrigin: http://"+dest+"\r\nX-Table-Client: chuanma\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: "+body.Length+"\r\n\r\n");
                    stream.Write(body,0,body.Length);stream.Flush();string first;var h=Headers(stream,out first);
                    if(!first.StartsWith("HTTP/1.1 200 "))throw new IOException();
                    return Content(stream,h,262144);
                }
            }
        }
    }
}
