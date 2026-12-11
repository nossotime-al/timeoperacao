// Leva quem abriu por http:// para https:// (fica num arquivo próprio porque a trava de segurança do site bloqueia código solto na página).
if (location.protocol === "http:" && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) location.replace("https:" + location.href.slice(5))
