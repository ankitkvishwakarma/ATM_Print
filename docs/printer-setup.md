# Printer configuration (Windows)

## USB
Connect the USB cable. Open Settings > Bluetooth & devices > Printers & scanners. Add the device and install the correct manufacturer's driver. Print a Windows test page. Refresh SmartPrint and select the Windows queue.

## LAN / Wi-Fi
1. Connect the printer and PC to the same trusted local network. Find the IP address from the printer's configuration page or router. Reserve that IP in the router if appropriate.
2. Open Windows Settings > Bluetooth & devices > Printers & scanners > Add device. If Windows cannot find it automatically, use Add manually and add a printer by TCP/IP address or hostname.
3. Select the appropriate manufacturer's driver. Use the protocol supported by that model (IPP, RAW TCP 9100, or LPR as documented by the manufacturer). Never expose these ports to the internet.
4. Print a Windows test page, then refresh the installed devices in SmartPrint.

SmartPrint does not infer USB/LAN from the printed name, nor promise live online status for an installed queue. An installed queue can exist even when its printer is offline. The Windows printer driver is the hardware abstraction.

## Troubleshooting

- No printer: ensure the driver is installed for the same Windows account running Electron. Check Get-Printer and Get-Service Spooler.
- LAN printer not found: confirm the correct IP and network. Try printing from Windows before troubleshooting SmartPrint.
- No paper after submission: inspect Windows print queue and physical printer; check paper, toner, jam and connection. Do not repeatedly submit an uncertain job.
- Driver settings ignored: inspect the driver's printing preferences and test supported paper/color/duplex combinations.
- Electron reports server unavailable: run pnpm setup, check that port 3100 is available and open http://127.0.0.1:3100/api/health.
