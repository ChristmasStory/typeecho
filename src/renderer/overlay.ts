const el = document.getElementById('ov')!;
const dot = document.getElementById('dot')!;
const text = document.getElementById('text')!;

type Payload = { kind: 'listening' | 'working' | 'done' | 'error'; text?: string };

window.api.on('overlay:state', (p: Payload) => {
  el.classList.remove('listening', 'working', 'done', 'error');
  el.classList.add(p.kind);
  text.textContent = p.text ?? '';
  if (p.kind === 'listening') dot.textContent = '●';
  else if (p.kind === 'working') dot.textContent = '◌';
  else if (p.kind === 'done') dot.textContent = '✓';
  else dot.textContent = '!';
});
