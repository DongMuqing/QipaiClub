using System;
using System.Text.RegularExpressions;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace Chuanma {
    internal sealed partial class GameWindow {
        // Runs only under --self-test, in the disposable WebView profile. A
        // separate browser takes the other seat in each direction.
        async Task WaitElement(string selector, bool click = false) {
            string find="document.querySelector("+json.Serialize(selector)+")";
            int limit=String.IsNullOrEmpty(Environment.GetEnvironmentVariable("CHUANMA_TEST_ROLE"))?160:850;
            for(int i=0;i<limit;i++){
                string script="(()=>{let el="+find+";if(!el||el.disabled)return false;"+(click?"el.click();":"")+"return true})()";
                if(await view.CoreWebView2.ExecuteScriptAsync(script)=="true")return;
                await Task.Delay(120);
            }
            string info=await view.CoreWebView2.ExecuteScriptAsync("document.querySelector('.lan-error')?.textContent || document.body.innerText.slice(0,300)");
            throw new Exception("Waiting for "+selector+" got "+info);
        }
        async Task TestLan(string join) {
            if(!Program.SelfTest||!Regex.IsMatch(join,@"^http://127\.0\.0\.1:183(?:3[7-9]|4[0-9]|5[0-6])/#\d{6}$"))throw new Exception("An isolated loopback room is required");
            string role=Environment.GetEnvironmentVariable("CHUANMA_TEST_ROLE");
            string prefix=Path.Combine(Program.Root,"lan-"+join.Substring(join.Length-6));
            if(role!="guest")await TestHosting(prefix);
            if(role!="host")await TestJoining(join);
            File.WriteAllText(prefix+"-result.txt",(role??"host and guest")+" OK");
        }
        async Task TestHosting(string prefix) {
            var core=view.CoreWebView2;
            await WaitElement(".lan-banner .gold",true);
            await WaitElement(".lan-submit",true);
            await WaitElement(".lan-invite code");
            var address=await core.ExecuteScriptAsync("document.querySelector('.lan-invite code').textContent");
            var endpoint=json.Deserialize<string>(address);
            var testUrl="http://127.0.0.1:"+new Uri(endpoint).Port+"/"+new Uri(endpoint).Fragment;
            File.WriteAllText(prefix+".txt",testUrl);
            await WaitElement(".wait-controls button.gold",true);
            await WaitElement(".modal-footer .gold",true);
            await WaitElement(".actions .btn:not(.gold)",true);
            await WaitElement(".actions .gold",true);
            await WaitElement(".actions .missing-button");
            using(var shot=File.Create(Path.Combine(Program.Root,"lan-host.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,shot);
            await WaitElement("button[aria-label='解散确认']",true);
            await WaitElement(".modal-footer button.red",true);
            await WaitElement(".lobby");
        }
        async Task TestJoining(string join) {
            var core=view.CoreWebView2;
            await WaitElement(".lan-banner button:not(.gold)",true);
            await WaitElement(".join-fields input");
            await core.ExecuteScriptAsync("(()=>{const el=document.querySelector('.join-fields input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,"+json.Serialize(join)+");el.dispatchEvent(new Event('input',{bubbles:true}))})()");
            await WaitElement(".lan-submit",true);
            await WaitElement(".wait-controls button",true);
            await WaitElement(".actions .btn:not(.gold)",true);
            await WaitElement(".actions .gold",true);
            await WaitElement(".actions .missing-button");
            using(var shot=File.Create(Path.Combine(Program.Root,"lan-guest.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,shot);
            await WaitElement("button[aria-label='离开确认']",true);
            await WaitElement(".modal-footer button.red",true);
            await WaitElement(".lobby");
        }
    }
}
