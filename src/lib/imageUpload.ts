/**
 * Utilitário de processamento e compressão de fotos no navegador (Canvas HTML5).
 * Redimensiona proporcionalmente e converte para WebP/JPEG otimizado (~35 KB - 140 KB)
 * para carregamento rápido no Cardápio Digital mobile e persistência segura no banco.
 */

export interface CompressImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxDataUrlLength?: number;
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }
  if (file.size > 18 * 1024 * 1024) {
    throw new Error('A imagem original excede 18 MB. Escolha uma foto menor.');
  }

  const maxWidth = options.maxWidth ?? 800;
  const maxHeight = options.maxHeight ?? 600;
  const initialQuality = options.quality ?? 0.82;
  const maxLen = options.maxDataUrlLength ?? 320000;

  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadHtmlImage(dataUrl);

  let width = img.naturalWidth || img.width || maxWidth;
  let height = img.naturalHeight || img.height || maxHeight;

  const ratio = Math.min(1, maxWidth / width, maxHeight / height);
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem neste navegador.');
  }

  // Fundo branco suave caso seja PNG transparente convertido para JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  // Tenta WebP primeiro (melhor nitidez/tamanho), com fallback automático para JPEG
  const mimeCandidates = ['image/webp', 'image/jpeg'];
  for (const mime of mimeCandidates) {
    let q = initialQuality;
    while (q >= 0.45) {
      const encoded = canvas.toDataURL(mime, q);
      if (encoded.startsWith(`data:${mime}`) && encoded.length <= maxLen) {
        return encoded;
      }
      if (!encoded.startsWith(`data:${mime}`)) {
        break; // Navegador não suporta encoding WebP, tenta JPEG
      }
      q -= 0.12;
    }
  }

  // Último fallback reduzindo dimensão pela metade
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = Math.max(1, Math.round(width * 0.65));
  smallCanvas.height = Math.max(1, Math.round(height * 0.65));
  const sCtx = smallCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#FFFFFF';
    sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
    sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    const fallback = smallCanvas.toDataURL('image/jpeg', 0.7);
    if (fallback.length <= 440000) return fallback;
  }

  throw new Error('Não foi possível comprimir a foto dentro do limite permitido. Tente outra imagem.');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Formato de imagem não reconhecido.'));
    img.src = src;
  });
}
