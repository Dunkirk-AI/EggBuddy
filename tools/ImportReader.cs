using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Automation;

// Only called by an explicit import action. Never part of a game snapshot.
static class ImportReader {
    static AutomationElementCollection Find(AutomationElement root,ControlType type) {
        return root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,type));
    }
    static object OpenChats() {
        var result=new List<object>();
        foreach(string browser in new[]{"chrome","msedge"}) foreach(var p in Process.GetProcessesByName(browser)) using(p) {
            try {
                var hwnd=p.MainWindowHandle;
                if(hwnd==IntPtr.Zero)continue;
                var window=AutomationElement.FromHandle(hwnd);
                foreach(AutomationElement doc in Find(window,ControlType.Document)) {
                    object pattern;
                    if(!doc.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))continue;
                    string url=((ValuePattern)pattern).Current.Value;
                    if(!Regex.IsMatch(url,@"^https://chatgpt\.com/(?:g/[^/]+/)?c/[\w-]+(?:[/?#]|$)"))continue;
                    var lines=new StringBuilder();
                    foreach(AutomationElement node in Find(doc,ControlType.Text)) {
                        string value=node.Current.Name.Trim();
                        if(Regex.IsMatch(value,@"^(你说|You said)\s*[:：]?$",RegexOptions.IgnoreCase))value="玩家：";
                        else if(Regex.IsMatch(value,@"^ChatGPT\s*(说|said)\s*[:：]?$",RegexOptions.IgnoreCase))value="助手：";
                        if(lines.Length==0 && value!="玩家：")continue;
                        if(value.Length>0)lines.AppendLine(value);
                        if(lines.Length>2000000)break;
                    }
                    if(lines.Length>0)result.Add(new{title=doc.Current.Name,text=lines.ToString()});
                }
            } catch(Exception) { /* Closed or inaccessible window. */ }
        }
        return result;
    }
    static void ReadZip(string path) {
        long remaining=128L*1024*1024;
        using(var file=File.OpenRead(path))using(var zip=new ZipArchive(file,ZipArchiveMode.Read)){
            Console.Write("[");
            bool first=true;
            foreach(var entry in zip.Entries){
                if(!Regex.IsMatch(entry.Name,@"^conversations(?:[-_]\d+)?\.json$",RegexOptions.IgnoreCase))continue;
                if(entry.Length>remaining)throw new InvalidDataException();
                if(!first)Console.Write(",");
                first=false;
                using(var text=new StreamReader(entry.Open(),Encoding.UTF8)){
                    var buffer=new char[16384];int n;
                    while((n=text.Read(buffer,0,buffer.Length))>0){
                        remaining-=n;
                        if(remaining<0)throw new InvalidDataException();
                        Console.Write(buffer,0,n);
                    }
                }
            }
            Console.Write("]");
        }
    }
    public static int Run(string[] args){
        Console.OutputEncoding=new UTF8Encoding(false);
        try{
            if(args[0]=="chatgpt"&&args.Length==1)Console.Write(new JavaScriptSerializer{MaxJsonLength=8000000}.Serialize(OpenChats()));
            else if(args[0]=="export"&&args.Length==2)ReadZip(args[1]);
            else return 2;
            return 0;
        }catch{return 1;}
    }
}
