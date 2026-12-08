/**
 * Qual app este build é (dono 08/12): o mesmo código gera dois sites.
 * - Time em Campo (timeemcampo.site): vistorias, formulários e relatórios. Sem chamados.
 * - Time Resolve (timeresolve.site): só chamados (abrir e resolver). Gerado com VITE_APP=resolve.
 */
export const RESOLVE = import.meta.env.VITE_APP === 'resolve'
/** Nome curto do app, para topo, suporte e marca. */
export const NOME_APP = RESOLVE ? 'Resolve' : 'Em Campo'
export const APP_COMPLETO = RESOLVE ? 'Time Resolve' : 'Time em Campo'
