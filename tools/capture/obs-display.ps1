<#
  《钢铁脉冲》录屏环境 · 检测主显示器 DeviceID

  OBS 的「显示器采集」源（source id = monitor_capture）需要一个 monitor_id，
  它必须是 EnumDisplayDevices(EDD_GET_DEVICE_INTERFACE_NAME) 返回的 DeviceID
  （形如 \\?\DISPLAY#XXX#...），否则 OBS 只会显示「请选择显示器」而没有画面。

  本脚本按 OBS 源码 plugins/win-capture/duplicator-monitor-capture.c 里的同一套
  逻辑枚举显示器，输出主显示器的 DeviceID。

  用法：powershell -NoProfile -ExecutionPolicy Bypass -File obs-display.ps1
  输出：一行 DeviceID；失败时输出 \\.\DISPLAY1（OBS 的 fallback 路径也能匹配）
#>
$ErrorActionPreference = 'Stop'

$src = @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public class SteelPulseDisplay {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public struct DISPLAY_DEVICE {
        public int cb;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]  public string DeviceName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
        public int StateFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public struct MONITORINFOEX {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public int dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string szDevice;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    public delegate bool MonitorEnumProc(IntPtr hMonitor, IntPtr hdc, IntPtr lprc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Ansi)]
    public static extern bool EnumDisplayDevicesA(string lpDevice, uint iDevNum, ref DISPLAY_DEVICE lpDisplayDevice, uint dwFlags);
    [DllImport("user32.dll", CharSet = CharSet.Ansi)]
    public static extern bool GetMonitorInfoA(IntPtr hMonitor, ref MONITORINFOEX lpmi);
    [DllImport("user32.dll")]
    public static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr lprcClip, MonitorEnumProc lpfnEnum, IntPtr dwData);

    /// 返回主显示器的 DeviceID（EDD_GET_DEVICE_INTERFACE_NAME 形式）；找不到则返回 "\\.\DISPLAY1"
    public static string PrimaryDeviceId() {
        string fallback = @"\\.\DISPLAY1";
        string found = null;
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, delegate(IntPtr h, IntPtr hdc, IntPtr r, IntPtr d) {
            if (found != null) return true;
            MONITORINFOEX mi = new MONITORINFOEX();
            mi.cbSize = Marshal.SizeOf(typeof(MONITORINFOEX));
            if (!GetMonitorInfoA(h, ref mi)) return true;
            string sz = mi.szDevice == null ? "" : mi.szDevice.TrimEnd('\0');
            DISPLAY_DEVICE dd = new DISPLAY_DEVICE();
            dd.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
            if (EnumDisplayDevicesA(sz, 0, ref dd, 1)) {   // EDD_GET_DEVICE_INTERFACE_NAME
                string id = dd.DeviceID == null ? "" : dd.DeviceID.TrimEnd('\0');
                if (id.Length > 0) found = id;
            }
            bool primary = (mi.dwFlags & 1) != 0;   // MONITORINFOF_PRIMARY
            if (primary && found == null) found = sz;
            return true;
        }, IntPtr.Zero);
        return found ?? fallback;
    }
}
'@

Add-Type -TypeDefinition $src
Write-Output ([SteelPulseDisplay]::PrimaryDeviceId())
