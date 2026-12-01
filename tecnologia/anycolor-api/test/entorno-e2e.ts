// Las suites e2e comparten IP y contadores en Redis: se suben los límites por IP
// para que no se estorben entre sí. Las pruebas de límite y fuerza bruta los ajustan aparte.
process.env.LIMITE_GENERAL = '100000';
process.env.LIMITE_REGISTRO = '100000';
process.env.LIMITE_LOGIN = '100000';
process.env.LIMITE_BLOQUEOS = '100000';
