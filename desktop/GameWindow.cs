using System;
using System.IO;
using System.Drawing;
using System.Collections.Generic;
using System.Net.Http;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Chuanma {
    internal sealed partial class GameWindow : Form {
        const string Home = "https://mahjong.localhost/";
        const string JsonType = "application/json";
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 2097152 };
        readonly WebView2 view = new WebView2();
        readonly Dictionary<int, CancellationTokenSource> jobs = new Dictionary<int, CancellationTokenSource>();
        readonly HttpClient client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false,
            AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate }) {
            Timeout = TimeSpan.FromSeconds(60), MaxResponseContentBufferSize = 1024 * 1024
        };
        readonly HashSet<string> allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "Authorization", "x-api-key", "anthropic-version", "anthropic-dangerous-direct-browser-access", "x-goog-api-key", "api-key", "ark-beta-systemone-api"
        };
        LanHost rooms;
        bool full = false;
        Rectangle previousBounds;
        FormWindowState previousState;
        internal int ExitCode;

        public GameWindow() {
            Text = Program.Title;
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Color.FromArgb(251, 250, 245);
            StartPosition = FormStartPosition.CenterScreen;
            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            float scale;
            using (var g = CreateGraphics()) scale = g.DpiX / 96f;
            MinimumSize = new Size(Math.Min((int)(680 * scale), area.Width - 40), Math.Min((int)(580 * scale), area.Height - 50));
            Size = new Size(Math.Min((int)(1296 * scale),area.Width - 44), Math.Min((int)(918 * scale),area.Height - 42));
            view.Dock = DockStyle.Fill;
            view.DefaultBackgroundColor = BackColor;
            AllowDrop = false;
            view.AllowExternalDrop = false;
            Controls.Add(view);
            if (Program.SelfTest) { ShowInTaskbar = false; Opacity = 0; }
            Shown += Initialize;
            FormClosed += delegate { foreach (var job in jobs.Values) job.Cancel(); client.Dispose(); if(rooms!=null) rooms.Dispose(); };
        }

        async void Initialize(object sender, EventArgs args) {
            try {
                CoreWebView2Environment.SetLoaderDllFolderPath(Program.LoaderFolder);
                var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Root, "Profile"));
                await view.EnsureCoreWebView2Async(environment);
                var core = view.CoreWebView2;
                var settings = core.Settings;
                settings.AreDefaultContextMenusEnabled = false;
                settings.AreDevToolsEnabled = false;
                settings.AreHostObjectsAllowed = false;
                settings.IsStatusBarEnabled = false;
                settings.IsGeneralAutofillEnabled = false;
                settings.IsPasswordAutosaveEnabled = false;
                settings.IsZoomControlEnabled = false;
                settings.AreBrowserAcceleratorKeysEnabled = false;
                core.NavigationStarting += (s, e) => { e.Cancel = e.Uri != Home; };
                core.NewWindowRequested += (s, e) => { e.Handled = true; };
                core.PermissionRequested += (s, e) => { e.State = CoreWebView2PermissionState.Deny; };
                core.DownloadStarting += (s, e) => { e.Cancel = true; };
                // All UI code is embedded. Network requests must use the constrained message handler below.
                core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (s, e) => {
                    if (e.Request.Uri == Home && e.ResourceContext == CoreWebView2WebResourceContext.Document) {
                        e.Response = environment.CreateWebResourceResponse(new MemoryStream(Program.Resource("Game.html")), 200,
                            "OK", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\n");
                    } else if (!e.Request.Uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) {
                        e.Response = environment.CreateWebResourceResponse(null, 403, "Forbidden", "");
                    }
                };
                core.WebMessageReceived += OnMessage;
                if (Program.SelfTest) core.NavigationCompleted += Test;
                core.Navigate(Home);
            } catch (Exception ex) { Fail(ex); }
        }

        void Fail(Exception ex) {
            ExitCode = 1;
            Program.Error(ex);
            Close();
        }
        string FullScreen() {
            if (full) {
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = previousBounds;
                WindowState = previousState;
            } else {
                var bounds = Screen.FromControl(this).Bounds;
                previousState = WindowState;
                previousBounds = previousState == FormWindowState.Normal ? Bounds : RestoreBounds;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = bounds;
            }
            full = !full;
            return full ? "true" : "false";
        }

        static string Secret(string action, string key, string url, string token) {
            var id = Guid.ParseExact(key, "D");
            string folder = Path.Combine(Program.Root,"Tokens");
            string path = Path.Combine(folder, id.ToString("N") + ".bin");
            var entropy = Encoding.UTF8.GetBytes("Chuanma:" + key + "@" + url);
            if (action == "store") {
                if (String.IsNullOrWhiteSpace(token) || token.Length > 8192) throw new ArgumentException();
                var bytes = ProtectedData.Protect(Encoding.UTF8.GetBytes(token), entropy, DataProtectionScope.CurrentUser);
                Directory.CreateDirectory(folder);
                File.WriteAllBytes(path, bytes);
            } else if (File.Exists(path)) {
                if (action == "load") return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(path),entropy,DataProtectionScope.CurrentUser));
                if (action == "remove") File.Delete(path);
            }
            return "";
        }

        async Task<string> Model(Dictionary<string,object> data, CancellationToken cancellation) {
            var dest = new Uri((string)data["url"]);
            bool local = dest.Host == "127.0.0.1" || dest.Host == "localhost" || dest.Host == "[::1]";
            if ((dest.Scheme != "https" && !(local && dest.Scheme == "http")) || dest.UserInfo != "" || dest.Query != "" || dest.Fragment != "")
                throw new ArgumentException();
            string path = dest.AbsolutePath;
            bool list = data.ContainsKey("method") && (string)data["method"] == "GET";
            if (list ? !path.EndsWith("/models") : (!path.EndsWith("/chat/completions") && !path.EndsWith("/responses") && !path.EndsWith("/messages") && !path.EndsWith(":generateContent") && !path.EndsWith(":rawPredict") && !path.EndsWith("/systemone") && !path.EndsWith("/decisions"))) throw new ArgumentException();
            string body = (string)data["body"];
            if (body.Length > 131072) throw new ArgumentException();
            using (var req = new HttpRequestMessage(list ? HttpMethod.Get : HttpMethod.Post, dest)) {
                if (!list) req.Content = new StringContent(body, Encoding.UTF8, JsonType);
                req.Headers.UserAgent.ParseAdd("Chuanma/3.3");
                foreach (var pair in (Dictionary<string,object>)data["headers"]) {
                    var value = (string)pair.Value;
                    if (pair.Key == "Content-Type" && value == JsonType) continue;
                    if (!allowed.Contains(pair.Key) || value.Contains("\r") || value.Contains("\n")) throw new ArgumentException();
                    req.Headers.Add(pair.Key, value);
                }
                using (var response = await client.SendAsync(req, cancellation)) {
                    var text = await response.Content.ReadAsStringAsync();
                    return json.Serialize(new { status = (int)response.StatusCode, text });
                }
            }
        }

        async void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
            if (e.Source != Home || view.Source.AbsoluteUri != Home) return;
            int id = 0;
            string result = "", error = null;
            try {
                var data = json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
                var action = (string)data["action"];
                id = (int)data["id"];
                switch (action) {
                    case "lanOpen":
                        if(rooms!=null)rooms.Dispose();
                        rooms=new LanHost();result=rooms.Start();break;
                    case "lanSync": result=await rooms.Sync(data);break;
                    case "lanClose": if(rooms!=null)rooms.Dispose();rooms=null;result="{}";break;
                    case "lanCall": result=await Task.Run(()=>LanHost.Join((string)data["address"],(string)data["body"]));break;
                    case "fullscreen": result = FullScreen(); break;
                    case "store": case "load": case "remove":
                        result = Secret(action, (string)data["key"], (string)data["url"], data.ContainsKey("token") ? (string)data["token"] : ""); break;
                    case "model":
                        using (var task = new CancellationTokenSource()) {
                            jobs.Add(id, task);
                            try { result = await Model(data, task.Token); } finally { jobs.Remove(id); }
                        }
                        break;
                    case "cancel": if (jobs.ContainsKey(id)) jobs[id].Cancel(); return;
                    default: return;
                }
            } catch (OperationCanceledException) { error = "模型响应超时"; }
            catch (Exception ex) {
                error = "网络连接失败，请检查网络、代理和接口地址";
                for (Exception cause = ex; cause != null; cause = cause.InnerException) {
                    var web = cause as WebException;
                    if (web == null) continue;
                    if (web.Status == WebExceptionStatus.NameResolutionFailure) error = "域名解析失败，请核对 API 地址";
                    if (web.Status == WebExceptionStatus.TrustFailure || web.Status == WebExceptionStatus.SecureChannelFailure) error = "TLS 安全连接失败，请检查站点证书和系统时间";
                    if (web.Status == WebExceptionStatus.Timeout) error = "模型响应超时";
                    if (web.Status == WebExceptionStatus.ProxyNameResolutionFailure) error = "代理地址解析失败";
                }
            }
            if (!IsDisposed && !view.IsDisposed && view.Source.AbsoluteUri == Home) {
                view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { id, result, error }));
            }
        }

        // This diagnostic uses an isolated local profile and synthetic data only.
        async void Test(object sender, CoreWebView2NavigationCompletedEventArgs e) {
            try {
                if (!e.IsSuccess) throw new Exception("Navigation: " + e.WebErrorStatus);
                await Task.Delay(420);
                var core = view.CoreWebView2;
                var lobby = await core.ExecuteScriptAsync("[document.title,document.querySelectorAll('.game-choice').length,document.querySelectorAll('.variants tbody tr').length,!!window.chrome.webview]");
                if (!lobby.Contains(Program.Edition == "full" ? ",3,0,true" : ",0,4,true")) throw new Exception("Lobby: " + lobby);
                using (var png = File.Create(Path.Combine(Program.Root,"lobby.png"))) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                var testJoin = Environment.GetEnvironmentVariable("CHUANMA_TEST_JOIN");
                if (!String.IsNullOrEmpty(testJoin)) {
                    await TestLan(testJoin);
                    Close();
                    return;
                }
                await core.ExecuteScriptAsync("document.querySelector('nav button:nth-child(2)').click()");
                await Task.Delay(250);
                await core.ExecuteScriptAsync("document.querySelector('dialog .btn.gold').click()");
                await Task.Delay(180);
                await core.ExecuteScriptAsync("document.querySelector('dialog .btn.gold')?.click()");
                await Task.Delay(250);
                var state = await core.ExecuteScriptAsync("[document.title,document.querySelectorAll('.profile').length,document.querySelectorAll('.hand-tile').length,!!window.chrome.webview]");
                if (!state.Contains(",4,14,true") && !state.Contains(",4,13,true")) throw new Exception("Render: " + state);
                using (var png = File.Create(Path.Combine(Program.Root,"table.png"))) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                var id = Guid.NewGuid().ToString();
                Secret("store", id, Home, "test-key");
                if (Secret("load", id, Home, "") != "test-key") throw new Exception("DPAPI");
                Secret("remove", id, Home, "");
                if (Secret("load", id, Home, "") != "") throw new Exception("DPAPI delete");
                await core.ExecuteScriptAsync("Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent.includes('AI 供应商')).click()");
                await Task.Delay(360);
                var dialog = await core.ExecuteScriptAsync("document.querySelector('dialog[open] h2')?.textContent");
                if (!dialog.Contains("AI")) throw new Exception("Provider dialog: " + dialog);
                using (var png = File.Create(Path.Combine(Program.Root,"providers.png"))) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                int port;
                string check = "";
                if (int.TryParse(Environment.GetEnvironmentVariable("CHUANMA_TEST_PORT"),out port) && port>0 && port<65536) {
                    // Select OpenAI and enter a dedicated local mock endpoint with a dummy token.
                    await core.ExecuteScriptAsync("document.querySelector('.preset-grid [data-provider=openai]').click()");
                    await Task.Delay(170);
                    await core.ExecuteScriptAsync(@"(()=>{
                      const fields=document.querySelectorAll('.form-grid input');
                      const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
                      for (const [n,v] of [[1,'http://127.0.0.1:" + port + @"/v1'],[3,'synthetic-local-test']]) {
                        set.call(fields[n],v); fields[n].dispatchEvent(new Event('input',{bubbles:true}));
                      }
                    })()");
                    await Task.Delay(100);
                    await core.ExecuteScriptAsync("document.querySelector('.model-picker button').click()");
                    for (int i=0;i<70;i++) {
                        await Task.Delay(100);
                        if (await core.ExecuteScriptAsync("!!document.querySelector('.available-models select')") == "true") break;
                        if (i==69) throw new Exception("Model list: " + await core.ExecuteScriptAsync("document.querySelector('.provider-form .error')?.textContent"));
                    }
                    await core.ExecuteScriptAsync("let a=document.querySelector('.available-models select');a.selectedIndex=1;a.dispatchEvent(new Event('change',{bubbles:true}))");
                    await Task.Delay(100);
                    await core.ExecuteScriptAsync("document.querySelectorAll('.provider-form .modal-footer button')[1].click()");
                    for (int i=0;i<80;i++) {
                        await Task.Delay(100);
                        var ok = await core.ExecuteScriptAsync("!!document.querySelector('.provider-form .success')");
                        if (ok == "true") {check="Model bridge: OK\n"; break;}
                    }
                    if (check == "") throw new Exception("Local mock: " + await core.ExecuteScriptAsync("document.querySelector('.provider-form .error')?.textContent"));
                }
                File.WriteAllText(Path.Combine(Program.Root,"report.txt"), lobby + "\n" + state + "\n" + dialog + "\nDPAPI: OK\n" + check + core.Environment.BrowserVersionString,Encoding.UTF8);
                Close();
            } catch (Exception ex) { Fail(ex); }
        }
    }
}
