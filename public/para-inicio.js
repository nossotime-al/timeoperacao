// O endereço antigo das telas novas (novo.html) agora leva para a entrada do app, mantendo o que vier depois do ? e do #.
location.replace("./" + location.search + location.hash)
