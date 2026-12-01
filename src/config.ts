import c from '../modelo.config.json'

/** Identidade do app (vem do modelo.config.json). */
export const CFG = c as {
  orgao: string; orgao_logo_alt: string; cidade: string; uf: string; secretaria: string; vinculo: string; area: string
  titulo: string; nome_curto: string; rede: string; unidade_tipo: string; cor: string; site_url: string; chave_local: string; ia_ativa: boolean
}
