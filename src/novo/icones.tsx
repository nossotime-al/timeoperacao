/** Ícones de linha do novo layout (traço 1.8, cantos redondos). */
const P = {
  seta: 'M5 12h14 M13 6l6 6-6 6',
  voltar: 'M19 12H5 M11 6l-6 6 6 6',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  olhoFechado: 'M3 3l18 18 M10.6 10.6a3 3 0 0 0 4.2 4.2 M9.9 5.2A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1 M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6',
  cadeado: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  doc: 'M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5',
  fechar: 'M6 6l12 12 M18 6 6 18',
  casa: 'M4 11l8-7 8 7 M6 10v10h12V10',
  lista: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
  grafico: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  grade: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  mais: 'M5 12h.01 M12 12h.01 M19 12h.01',
  brilho: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  sair: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10',
  paleta: 'M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.6-1.2-.6-2 0-.9.7-1.4 1.6-1.4H17a4 4 0 0 0 4-4c0-5-4-9-9-9z M7.5 11h.01 M10 7h.01 M15 7h.01',
  ok: 'M5 12l5 5 9-10',
  // etapa 2: tipo de visita, local e chegada
  busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4',
  alvo: 'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 11.2a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  pin: 'M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  relogio: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  pessoa: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5',
  vistoria: 'M9 11l3 3 8-8 M20 12v7H4V5h11',
  auditoria: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4 M8 11h6',
  urgencia: 'M12 4L2.5 20h19z M12 10v4 M12 17h.01',
  alerta: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8v5 M12 16h.01',
  historico: 'M3 12a9 9 0 1 0 3-6.7 M3 4v4h4 M12 8v4l3 2',
  direita: 'M9 6l6 6-6 6',
  trocar: 'M7 7h12l-3-3 M17 17H5l3 3',
  // etapa 3: coleta por ambiente
  microfone: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3',
  parar: 'M7 7h10v10H7z',
  play: 'M8 5l11 7-11 7z',
  pausa: 'M8 5v14 M16 5v14',
  lapis: 'M4 20l4-1 11-11-3-3L5 16z M14 7l3 3',
  clipe: 'M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.5-7.5',
  lixo: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  baixo: 'M6 9l6 6 6-6',
  enviar: 'M12 19V5 M6 11l6-6 6 6',
  apoio: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2 20c0-3 2.7-5 6-5s6 2 6 5 M14.5 15.2c.5-.1 1-.2 1.5-.2 3.3 0 6 2 6 5',
  conferencia: 'M9 3h6v3H9z M7 4.5H5V21h14V4.5h-2 M9 13.5l2 2 4-4',
  sanitaria: 'M12 3l8 3v6c0 4.6-3.4 8.4-8 9-4.6-.6-8-4.4-8-9V6z M12 8.5v6 M9 11.5h6',
  fabrica: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M16.5 13.5v6 M13.5 16.5h6',
  somar: 'M12 5v14 M5 12h14',
  docpdf: 'M7 3h7l4 4v14H7z M14 3v4h4 M9.5 13h5 M9.5 16.5h3',
  // roteiros novos (dono 11/12, "Todas")
  merenda: 'M5 3v7a2 2 0 0 0 4 0V3 M7 10v11 M18 21V3c-2 1.5-3 4-3 8h3',
  onibus: 'M5 4h14v13H5z M5 11h14 M8 20v-3 M16 20v-3 M8 14.5h.01 M16 14.5h.01',
  regua: 'M3 16L16 3l5 5L8 21z M7 12l2 2 M10 9l2 2 M13 6l2 2',
  selo: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M9.5 9l2 2 3-3.5 M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7',
  gota: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5',
  cras: 'M4 10l8-6 8 6 M6 9v11h12V9 M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M9 18c0-1.7 1.3-3 3-3s3 1.3 3 3',
  abrigo: 'M4 11l8-7 8 7 M6 10v10h12V10 M12 18s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4z',
  caixa: 'M3 8l9-5 9 5v8l-9 5-9-5z M3 8l9 5 9-5 M12 13v8',
  caminhao: 'M2 6h12v10H2z M14 9h4l3 3v4h-7 M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pilula: 'M4.9 12.9l8-8a4.95 4.95 0 0 1 7 7l-8 8a4.95 4.95 0 0 1-7-7z M8.9 8.9l7 7',
  mosquito: 'M12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M12 12v8 M12 14l-5 3 M12 14l5 3 M10.5 9L6 5 M13.5 9L18 5 M11 8l-1-4 M13 8l1-4',
  cracha: 'M5 4h14v17H5z M9 4V2h6v2 M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M8.5 17c0-1.9 1.6-3.2 3.5-3.2s3.5 1.3 3.5 3.2',
  acesso: 'M11 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z M11 8v6h5l2 5 M11 11h5 M8.5 11a5.5 5.5 0 1 0 7 7',
  entulho: 'M3 20h18 M5 20l3-6h3l2 3 3-5 3 8 M8 9l2-4 3 2 M15 5h3v3',
  chama: 'M12 21c-3.9 0-7-2.8-7-6.5 0-3.7 3-5.5 3-9 2.5 1.5 4 3.5 4 6 1-1 1.5-2.5 1.5-4 2.5 2 5.5 4.5 5.5 7.5 0 3.5-3.1 6-7 6z',
  // pastas (mesmos desenhos do escopo, redesenhados em traço)
  saude: 'M12 21s-7.5-4.4-7.5-10.2A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.8C19.5 16.6 12 21 12 21z M12 11v5 M9.5 13.5h5',
  escola: 'M2 9l10-5 10 5-10 5z M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5',
  obra: 'M3 20h18 M5 20V10l7-5 7 5v10 M9 20v-6h6v6',
  social: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M17 11a2.5 2.5 0 1 0 0-5 M21 20c0-2.6-1.6-4.8-4-5.6',
  escudo: 'M12 3l8 3v6c0 4.6-3.4 8.4-8 9-4.6-.6-8-4.4-8-9V6z M9 12l2 2 4-4',
  limpeza: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6',
  pasta: 'M3 7h7l2 2h9v10H3z',
} as const
export type NomeIcone = keyof typeof P

export function Ic({ n, t = 20, w = 1.8 }: { n: NomeIcone; t?: number; w?: number }) {
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      {P[n].split(' M').map((d, i) => <path key={i} d={i === 0 ? d : 'M' + d} />)}
    </svg>
  )
}
