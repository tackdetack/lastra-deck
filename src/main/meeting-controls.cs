using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Automation;

// No window titles, URLs or labels leave this process.
public static class LastraMeeting {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr handle, out uint pid);

    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr handle);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);

    static bool Matches(IntPtr window,uint pid,bool background=false) {
        uint actual;
        if (window==IntPtr.Zero || GetWindowThreadProcessId(window,out actual)==0 || pid!=actual) return false;
        if (!background) return window==GetForegroundWindow();
        if (!IsWindowVisible(window) || IsIconic(window)) return false;
        try {
            using (var process=System.Diagnostics.Process.GetProcessById((int)pid))
                return String.Equals(process.ProcessName,"ms-teams",StringComparison.OrdinalIgnoreCase);
        } catch { return false; }
    }

    static bool MeetPage(AutomationElement window) {
        var documents=window.FindAll(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(AutomationElement.IsOffscreenProperty,false),
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Document)));
        if (documents.Count!=1) return false;
        object raw;
        if (!documents[0].TryGetCurrentPattern(ValuePattern.Pattern,out raw)) return false;
        string url=((ValuePattern)raw).Current.Value;
        return Regex.IsMatch(url??"", @"^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}/?(?:[?#].*)?$");
    }

    public static string Role(string label) {
        string clean=Regex.Replace((label??"").Trim(),@"\s*\((Ctrl|Alt|Control)[^)]*\)$","",RegexOptions.IgnoreCase).Trim().ToLowerInvariant();
        switch (clean) {
            case "mute": case "mute mic": case "mute microphone": case "mute my audio": case "turn off microphone":
            case "mute my microphone": case "disattiva audio": case "disattiva microfono": case "disattiva il microfono": return "mute";
            case "unmute": case "unmute mic": case "unmute microphone": case "unmute my audio": case "turn on microphone": case "unmute my microphone":
            case "riattiva audio": case "attiva audio": case "attiva microfono": case "attiva il microfono": case "riattiva microfono": return "unmute";
            case "stop video": case "stop my video": case "turn off camera": case "turn camera off":
            case "disattiva videocamera": case "interrompi video": case "disattiva video": case "disattiva la videocamera": return "camera-off";
            case "start video": case "start my video": case "turn on camera": case "turn camera on":
            case "attiva videocamera": case "avvia video": case "attiva video": case "attiva la videocamera": return "camera-on";
            case "leave": case "leave meeting": case "leave call": case "hang up": case "end call": case "abbandona": case "abbandona riunione":
            case "abbandona la chiamata": case "lascia la riunione": case "lascia riunione": case "esci dalla chiamata": return "leave";
            default: return "";
        }
    }

    public static string Incoming(long hwnd,uint pid,string caller,string action) {
        return IncomingCore(hwnd,pid,caller,action,false);
    }

    public static string IncomingBackground(long hwnd,uint pid,string caller,string action) {
        return IncomingCore(hwnd,pid,caller,action,true);
    }

    static string IncomingCore(long hwnd,uint pid,string caller,string action,bool background) {
        var handle=new IntPtr(hwnd);
        if (!Matches(handle,pid,background) || String.IsNullOrWhiteSpace(caller)) return "";
        var root=AutomationElement.FromHandle(handle);
        if (root==null || root.Current.ProcessId!=(int)pid) return "";
        var names=root.FindAll(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Text),
            new PropertyCondition(AutomationElement.IsOffscreenProperty,false),
            new PropertyCondition(AutomationElement.NameProperty,caller)));
        if (names.Count!=1) return "";
        var buttons=root.FindAll(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
            new PropertyCondition(AutomationElement.IsEnabledProperty,true),
            new PropertyCondition(AutomationElement.IsOffscreenProperty,false)));
        var found=new Dictionary<string,AutomationElement>();
        foreach (AutomationElement button in buttons) {
            var role=RingRole(button.Current.Name);
            if (role=="") continue;
            if (found.ContainsKey(role)) return "";
            found.Add(role,button);
        }
        if (found.Count!=2 || !Matches(handle,pid,background)) return "";
        if (action=="ring") return "ring";
        if (!found.ContainsKey(action)) return "";
        var target=found[action];
        object raw;
        if (!target.TryGetCurrentPattern(InvokePattern.Pattern,out raw) || names[0].Current.Name!=caller ||
            names[0].Current.IsOffscreen || target.Current.IsOffscreen || !target.Current.IsEnabled ||
            RingRole(target.Current.Name)!=action || !Matches(handle,pid,background)) return "";
        ((InvokePattern)raw).Invoke();
        return "sent";
    }

    // The direct deck key does not require access to Windows notification contents.
    // Bind it to the exact audio-answer/decline pair, not to a generic notification or a foreground chord.
    public static string IncomingDirect(long hwnd,uint pid,string expected,string action) {
        var handle=new IntPtr(hwnd);
        if (!Matches(handle,pid,true)) return "";
        var root=AutomationElement.FromHandle(handle);
        if (root==null || root.Current.ProcessId!=(int)pid) return "";
        var buttons=root.FindAll(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
            new PropertyCondition(AutomationElement.IsEnabledProperty,true),
            new PropertyCondition(AutomationElement.IsOffscreenProperty,false)));
        var found=new Dictionary<string,AutomationElement>();
        foreach (AutomationElement button in buttons) {
            var role=RingRole(button.Current.Name);
            if (role=="") continue;
            if (found.ContainsKey(role)) return "";
            found.Add(role,button);
        }
        if (!found.ContainsKey("answer") || !found.ContainsKey("decline") || !Matches(handle,pid,true)) return "";
        // Runtime IDs identify the actual accessibility elements. Return only an opaque digest.
        int[] answerId=found["answer"].GetRuntimeId(), declineId=found["decline"].GetRuntimeId();
        if (answerId==null || answerId.Length==0 || declineId==null || declineId.Length==0) return "";
        string stamp;
        using (var hash=SHA256.Create()) {
            string identity=hwnd.ToString()+":"+pid.ToString()+":"+String.Join(",",answerId)+":"+String.Join(",",declineId);
            stamp="ring:"+BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(identity))).Replace("-","").ToLowerInvariant();
        }
        if (action=="ring") return stamp;
        if (stamp!=expected || !found.ContainsKey(action)) return "";
        var target=found[action];
        object raw;
        if (!target.TryGetCurrentPattern(InvokePattern.Pattern,out raw) || !Matches(handle,pid,true) ||
            target.Current.IsOffscreen || !target.Current.IsEnabled || RingRole(target.Current.Name)!=action) return "";
        ((InvokePattern)raw).Invoke();
        return "sent";
    }

    public static string RingRole(string name) {
        string clean=Regex.Replace((name??"").Trim(),@"\s*\((Ctrl|Alt|Control)[^)]*\)$","",RegexOptions.IgnoreCase).Trim().ToLowerInvariant();
        switch (clean) {
            case "accept with audio": case "accept call with audio": case "answer with audio": case "accept audio call": case "accetta con audio": return "answer";
            case "decline call": case "rifiuta chiamata": case "rifiuta la chiamata": return "decline";
            default: return "";
        }
    }

    public static string Inspect(long hwnd,uint pid,string application,string command) {
        return InspectCore(hwnd,pid,application,command,false);
    }

    public static string InspectBackground(long hwnd,uint pid,string command) {
        return InspectCore(hwnd,pid,"teams",command,true);
    }

    static string InspectCore(long hwnd,uint pid,string application,string command,bool background) {
        var window=new IntPtr(hwnd);
        if (!Matches(window,pid,background)) return "";
        var root=AutomationElement.FromHandle(window);
        if (root==null || (background && root.Current.ProcessId!=(int)pid) || (application=="meet" && !MeetPage(root)) ||
            (application=="zoom" && root.Current.ClassName!="ZPContentViewWndClass")) return "";
        var buttons=root.FindAll(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
            new PropertyCondition(AutomationElement.IsEnabledProperty,true),
            new PropertyCondition(AutomationElement.IsOffscreenProperty,false)));
        var found=new Dictionary<string,AutomationElement>();
        foreach (AutomationElement button in buttons) {
            string role=Role(button.Current.Name);
            if (role=="") continue;
            if (found.ContainsKey(role)) return "";
            found.Add(role,button);
        }
        if (!found.ContainsKey("leave") || (!found.ContainsKey("mute") && !found.ContainsKey("unmute")) ||
            (found.ContainsKey("mute") && found.ContainsKey("unmute")) ||
            (found.ContainsKey("camera-on") && found.ContainsKey("camera-off")) || !Matches(window,pid,background)) return "";
        if (command=="read") return String.Join(",",found.Keys);
        if (!found.ContainsKey(command)) return "";
        var target=found[command];
        object raw;
        if (!target.TryGetCurrentPattern(InvokePattern.Pattern,out raw) || !Matches(window,pid,background) ||
            target.Current.IsOffscreen || !target.Current.IsEnabled || Role(target.Current.Name)!=command) return "";
        ((InvokePattern)raw).Invoke();
        return "sent";
    }
}
