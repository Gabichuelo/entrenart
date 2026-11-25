import * as React from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface QrCodeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  value: string;
  fileName?: string;
  shareMessage?: string;
}

export function QrCodeModal({
  open,
  onOpenChange,
  title,
  subtitle,
  value,
  fileName = 'qr-entrenar-t.png',
  shareMessage,
}: QrCodeModalProps) {
  const [dataUrl, setDataUrl] = React.useState<string>('');
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!open || !value) return;
    let active = true;
    QRCode.toDataURL(value, {
      width: 320,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const whatsappText = encodeURIComponent(
    shareMessage || `Inscríbete o accede desde aquí en ENTRENAR-T: ${value}`,
  );
  const whatsappUrl = `https://wa.me/?text=${whatsappText}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClose={() => onOpenChange(false)} className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {subtitle && <DialogDescription>{subtitle}</DialogDescription>}
        </DialogHeader>

        <div className="mt-4 flex flex-col items-center space-y-4">
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`Código QR para ${title}`}
                className="h-56 w-56 object-contain"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center text-xs text-muted-foreground">
                Generando QR...
              </div>
            )}
          </div>

          <div className="w-full rounded-lg border bg-muted/40 px-3 py-2 text-center">
            <p className="break-all font-mono text-xs text-foreground">{value}</p>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy} className="gap-1.5">
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar URL
                </>
              )}
            </Button>

            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="gap-1.5 text-emerald-700">
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </Button>
            </a>

            {value.startsWith('http') && (
              <a href={value} target="_blank" rel="noopener noreferrer">
                <Button variant="ghost" size="sm" className="gap-1">
                  <ExternalLink className="h-4 w-4" />
                  Abrir
                </Button>
              </a>
            )}
          </div>

          <Button size="sm" onClick={handleDownload} disabled={!dataUrl} className="gap-1.5">
            <Download className="h-4 w-4" />
            Descargar PNG
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
