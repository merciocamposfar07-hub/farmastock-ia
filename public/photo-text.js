async function readLabel(image) {
  if (!window.Tesseract) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './ocr/tesseract.min.js';
      script.onload = resolve;
      script.onerror = () => reject(Error('Motor de leitura indisponível.'));
      document.head.append(script);
    });
  }
  const path = new URL('./ocr/', location.href).href;
  const worker = await Tesseract.createWorker('por', 1, {
    workerPath: path + 'worker.min.js', corePath: path + 'tesseract-core-lstm.js',
    langPath: path, cacheMethod: 'none'
  });
  try {
    const result = await worker.recognize(image);
    return result.data.text.trim();
  } finally { await worker.terminate(); }
}
