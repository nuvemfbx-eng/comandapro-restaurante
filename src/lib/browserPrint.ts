import { Impressora } from '../types/domain';

export interface WebUsbSelection {
  usbDevice: string;
  usbLabel: string;
  usbVendorId: number;
  usbProductId: number;
  usbSerialNumber: string;
}

interface UsbEndpointLike {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: string;
}

interface UsbAlternateLike {
  interfaceClass: number;
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternate: UsbAlternateLike;
  alternates: UsbAlternateLike[];
}

interface UsbDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  configuration?: {
    configurationValue: number;
    interfaces: UsbInterfaceLike[];
  } | null;
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (configurationValue: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  releaseInterface: (interfaceNumber: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<{ status: string }>;
}

const AUTO_PRINT_KEY = 'comandapro_browser_autoprint';

// USB Class 7 = Printer + principais fabricantes de impressoras térmicas POS (Epson, Elgin, Bematech, Tanca, Star, Bixolon, Citizen, Daruma, conversores serial-USB)
const PRINTER_USB_FILTERS: Array<Record<string, number>> = [
  { classCode: 0x07 },
  { vendorId: 0x04b8 }, // Epson
  { vendorId: 0x0519 }, // Star Micronics
  { vendorId: 0x1504 }, // Bixolon
  { vendorId: 0x1d90 }, // Citizen
  { vendorId: 0x0dd4 }, // Custom / POS
  { vendorId: 0x20d1 }, // Elgin / SimTech
  { vendorId: 0x1fc9 }, // NXP / Elgin
  { vendorId: 0x0fe6 }, // Bematech / ICS
  { vendorId: 0x0483 }, // STMicroelectronics (Tanca / Daruma / Elgin)
  { vendorId: 0x1a86 }, // CH340 (Térmicas genéricas / 58mm)
  { vendorId: 0x067b }, // Prolific
  { vendorId: 0x0403 }, // FTDI
  { vendorId: 0x10c4 }, // Silicon Labs CP210x
];

function getUsbApi(): {
  requestDevice: (opts: { filters: Array<Record<string, number>> }) => Promise<UsbDeviceLike>;
  getDevices: () => Promise<UsbDeviceLike[]>;
} | null {
  if (typeof navigator === 'undefined') return null;
  return (navigator as unknown as { usb?: ReturnType<typeof getUsbApi> }).usb || null;
}

export function isWebUsbSupported(): boolean {
  return Boolean(getUsbApi());
}

export function formatUsbHex(num?: number | null): string {
  if (num === null || num === undefined || !Number.isFinite(Number(num))) return '0000';
  return Number(num).toString(16).padStart(4, '0').toLowerCase();
}

export function buildWebUsbDeviceId(vendorId: number, productId: number, serialNumber = ''): string {
  const base = `webusb:${formatUsbHex(vendorId)}:${formatUsbHex(productId)}`;
  return serialNumber ? `${base}:${serialNumber}` : base;
}

export async function pickUsbPrinterWithWebUSB(showAllDevices = false): Promise<WebUsbSelection | null> {
  const usb = getUsbApi();
  if (!usb) {
    throw new Error(
      'Seleção direta USB não é suportada neste navegador. Use Google Chrome ou Microsoft Edge no computador, ou escolha o modo "PC / Navegador (Mais Fácil)".'
    );
  }
  try {
    const dev = await usb.requestDevice({
      filters: showAllDevices ? [] : PRINTER_USB_FILTERS,
    });
    const labelParts = [dev.manufacturerName, dev.productName].filter(Boolean);
    const usbLabel =
      labelParts.join(' ').trim() || `Impressora USB (${formatUsbHex(dev.vendorId)}:${formatUsbHex(dev.productId)})`;
    const serial = (dev.serialNumber || '').trim();
    return {
      usbDevice: buildWebUsbDeviceId(dev.vendorId, dev.productId, serial),
      usbLabel,
      usbVendorId: dev.vendorId,
      usbProductId: dev.productId,
      usbSerialNumber: serial,
    };
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'NotFoundError' || err.name === 'AbortError')) {
      return null;
    }
    throw err;
  }
}

export async function getAuthorizedWebUsbDevices(): Promise<WebUsbSelection[]> {
  const usb = getUsbApi();
  if (!usb) return [];
  try {
    const list = await usb.getDevices();
    return list.map((dev) => {
      const labelParts = [dev.manufacturerName, dev.productName].filter(Boolean);
      const usbLabel =
        labelParts.join(' ').trim() || `Impressora USB (${formatUsbHex(dev.vendorId)}:${formatUsbHex(dev.productId)})`;
      const serial = (dev.serialNumber || '').trim();
      return {
        usbDevice: buildWebUsbDeviceId(dev.vendorId, dev.productId, serial),
        usbLabel,
        usbVendorId: dev.vendorId,
        usbProductId: dev.productId,
        usbSerialNumber: serial,
      };
    });
  } catch {
    return [];
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function sendEscPosViaWebUSB(printer: Impressora, escposBase64: string): Promise<void> {
  const usb = getUsbApi();
  if (!usb) {
    throw new Error('Este navegador não suporta WebUSB. Use Chrome/Edge ou altere a impressora para "PC / Navegador".');
  }

  const devices = await usb.getDevices();
  let target = devices.find((d) => {
    const id = buildWebUsbDeviceId(d.vendorId, d.productId, d.serialNumber || '');
    if (printer.usbDevice && id === printer.usbDevice) return true;
    if (
      printer.usbVendorId &&
      printer.usbProductId &&
      d.vendorId === printer.usbVendorId &&
      d.productId === printer.usbProductId
    ) {
      if (printer.usbSerialNumber && d.serialNumber) {
        return d.serialNumber === printer.usbSerialNumber;
      }
      return true;
    }
    return false;
  });

  if (!target) {
    throw new Error(
      'Impressora USB desconectada ou sem permissão neste computador. Clique em "Configurar" -> "Selecionar Impressora USB" para reconectar.'
    );
  }

  try {
    await target.open();
    if (!target.configuration) {
      await target.selectConfiguration(1);
    }

    const interfaces = target.configuration?.interfaces || [];
    let chosenIface: UsbInterfaceLike | null = null;
    let outEndpoint: UsbEndpointLike | null = null;

    // Prioriza interface classe 7 (Printer) com endpoint OUT
    for (const iface of interfaces) {
      const ep = iface.alternate?.endpoints?.find((e) => e.direction === 'out');
      if (ep && iface.alternate?.interfaceClass === 0x07) {
        chosenIface = iface;
        outEndpoint = ep;
        break;
      }
    }
    if (!chosenIface) {
      for (const iface of interfaces) {
        const ep = iface.alternate?.endpoints?.find((e) => e.direction === 'out');
        if (ep) {
          chosenIface = iface;
          outEndpoint = ep;
          break;
        }
      }
    }

    if (!chosenIface || !outEndpoint) {
      throw new Error('Interface de impressão USB (endpoint OUT) não encontrada neste dispositivo.');
    }

    await target.claimInterface(chosenIface.interfaceNumber);
    try {
      const bytes = base64ToBytes(escposBase64);
      const CHUNK_SIZE = 16384;
      for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
        const chunk = bytes.slice(offset, offset + CHUNK_SIZE);
        await target.transferOut(outEndpoint.endpointNumber, chunk);
      }
    } finally {
      await target.releaseInterface(chosenIface.interfaceNumber).catch(() => {});
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/access denied|unable to claim interface|protected/i.test(msg)) {
      throw new Error(
        'O Windows/Sistema está segurando esta impressora pelo driver padrão. Troque o modo dela para "PC / Navegador (Mais Fácil)" para imprimir normalmente pelo driver do sistema.'
      );
    }
    throw err;
  } finally {
    await target.close().catch(() => {});
  }
}

export function printReceiptViaBrowserDialog(
  textoCupom: string,
  title = 'Cupom ComandaPro',
  larguraMm: 58 | 80 = 80
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      reject(new Error('Impressão pelo navegador indisponível.'));
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const escapedTitle = title.replace(/[<>&"]/g, '');
    const escapedText = String(textoCupom || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      iframe.remove();
      reject(new Error('Não foi possível abrir o frame de impressão.'));
      return;
    }

    doc.open();
    doc.write(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapedTitle}</title>
  <style>
    @page { size: ${larguraMm}mm auto; margin: 2mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 4px;
      width: ${larguraMm === 58 ? '54mm' : '76mm'};
      font-family: "Courier New", Courier, monospace;
      font-size: ${larguraMm === 58 ? '11px' : '12px'};
      line-height: 1.3;
      color: #000;
      background: #fff;
    }
    pre {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
      font-family: inherit;
    }
  </style>
</head>
<body>
  <pre>${escapedText}</pre>
</body>
</html>`);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        resolve();
      } catch (err) {
        reject(err);
      } finally {
        setTimeout(() => iframe.remove(), 1500);
      }
    }, 120);
  });
}

export function getBrowserAutoPrintEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_PRINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setBrowserAutoPrintEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_PRINT_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}
