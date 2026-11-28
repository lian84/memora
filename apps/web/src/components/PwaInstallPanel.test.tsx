import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { PwaInstallPanel } from './PwaInstallPanel';

test('mostra le istruzioni di installazione quando il prompt non è disponibile', () => {
  const markup = renderToStaticMarkup(<PwaInstallPanel />);
  expect(markup).toContain('Installa Memora');
  expect(markup).toContain('Aggiungi Memora alla schermata Home');
  expect(markup).toContain('Apri il menu del browser');
});
