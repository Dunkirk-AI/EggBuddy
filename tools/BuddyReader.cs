using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// A short-lived, noninteractive snapshot. No window text, command lines or process memory.
class BuddyReader {
    delegate bool Visitor(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visitor visit, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int index);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int value, int length);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int id);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr handle, int flags, StringBuilder path, ref int size);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    static string GameFolder(int id) {
        IntPtr handle=OpenProcess(0x1000, false, id); // PROCESS_QUERY_LIMITED_INFORMATION
        if(handle==IntPtr.Zero) return "";
        try {
            int n=2048;
            var path=new StringBuilder(n);
            if (!QueryFullProcessImageName(handle,0,path,ref n)) return "";
            var match=Regex.Match(path.ToString(),@"\\(?:steamapps\\common|Epic Games|XboxGames|GOG Games|Riot Games|Ubisoft Game Launcher\\games|EA Games)\\([^\\]+)\\",RegexOptions.IgnoreCase);
            return match.Success ? match.Groups[1].Value : "";
        } finally { CloseHandle(handle); }
    }

    static object Windows(int owner) {
        var list=new List<object>();
        var seen=new HashSet<int>();
        int focus;
        GetWindowThreadProcessId(GetForegroundWindow(),out focus);
        bool behindBuddy=focus==owner;
        EnumWindows(delegate(IntPtr w,IntPtr unused) {
            int pid, cloaked;
            GetWindowThreadProcessId(w,out pid);
            if(pid<=0 || pid==owner || !IsWindowVisible(w) || seen.Contains(pid)) return true;
            if((GetWindowLong(w,-20)&0x80)!=0 || (DwmGetWindowAttribute(w,14,out cloaked,4)==0 && cloaked!=0)) return true;
            seen.Add(pid);
            bool minimized=IsIconic(w);
            string state=pid==focus ? "foreground" : behindBuddy && !minimized ? "behindBuddy" : "background";
            if(!minimized) behindBuddy=false;
            try {
                using(var p=Process.GetProcessById(pid)) {
                    string name=p.ProcessName;
                    int? minutes=null;
                    long? memory=null;
                    try { minutes=Math.Max(0,(int)(DateTime.Now-p.StartTime).TotalMinutes); memory=p.WorkingSet64/1048576; } catch {}
                    list.Add(new { name, folder=GameFolder(pid), state, minutes, memoryMB=memory });
                }
            } catch {} // May exit while enumerating, or deny access.
            return true;
        },IntPtr.Zero);
        return list;
    }
    static object Graphics() {
        var cards=new List<string>();
        using(var query=new ManagementObjectSearcher("SELECT Name FROM Win32_VideoController"))
        using(var result=query.Get())
            foreach(ManagementObject gpu in result) using(gpu) cards.Add(Convert.ToString(gpu["Name"]));
        return cards;
    }
    static int Main(string[] args) {
        if(args.Length>0 && (args[0]=="chatgpt"||args[0]=="export"))return ImportReader.Run(args);
        int pid;
        if(args.Length!=1) return 2;
        object result;
        if(args[0]=="graphics") result=Graphics();
        else if(int.TryParse(args[0],out pid) && pid>0) result=Windows(pid);
        else return 2;
        Console.OutputEncoding=new UTF8Encoding(false);
        Console.WriteLine(new JavaScriptSerializer().Serialize(result));
        return 0;
    }
}
