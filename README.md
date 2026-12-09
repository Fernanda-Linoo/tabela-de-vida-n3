# Sistema Web de Tabela de Vida Ecológica e Análise de Fator-Chave — UniRV

Trabalho da N3 de **ESW239 — Desenvolvimento de Software para Web** (Prof. Me. Sergio Souza Novak).
Backend + frontend + banco cobrindo os requisitos **RF001 a RF018** do DERS (entrega inicial: RF001–RF011; Abas 4 a 7: RF012–RF018).

| | |
|---|---|
| Aluna | Fernanda Oliveira Lino — matrícula 23207SFT013 |
| Backend | Node.js + TypeScript + Express, em classes (`/sistema/backend`, porta 3000) |
| Frontend | Angular 22 standalone + Signals + HttpClient + Leaflet (`/sistema/tabela-de-vida`, porta 4200) |
| Banco | PostgreSQL 14+ (`/sistema/script.sql`) |

## Como executar

Pré-requisitos: **Node.js 22.22+ (ou 24.15+)** e **PostgreSQL 14+** rodando localmente.

```bash
cd sistema
./start-backend.sh     # 1º terminal: cria .env, o papel/banco no PostgreSQL e aplica o script.sql; API em :3000
./start-frontend.sh    # 2º terminal: sobe o Angular em http://localhost:4200
```

Por padrão o backend conecta em `postgres:postgres@localhost:5432/tabela_vida`. Para outro usuário ou senha,
edite `sistema/backend/.env` (criado a partir de `.env.example` na primeira execução).
Para restaurar a carga inicial: `POST http://localhost:3000/api/database/seed` ou `npm run seed` dentro de `backend/`.

### macOS (Homebrew)

```bash
brew install node@22 postgresql@16
brew link --force node@22
brew services start postgresql@16
cd sistema && ./start-backend.sh      # cria sozinho o papel "postgres" (senha "postgres") se ele não existir
```

No Homebrew o superusuário padrão do PostgreSQL é o seu usuário do macOS; o `start-backend.sh` usa esse acesso
para criar o papel do `.env` na primeira execução.

**Fotos das culturas e pragas:** o banco referencia `assets/culturas/*.jpg` e `assets/pragas/*.jpg`. Descompacte o
`fotos_pragas_e_culturas.zip` do Classroom em `sistema/tabela-de-vida/public/assets/`, mantendo as subpastas
`culturas/` e `pragas/`. Sem as fotos, os cartões mostram a inicial do nome no lugar.

## Estrutura

```
sistema/
├── script.sql                  # 9 tabelas, 2 views e carga inicial (8 culturas, 30 pragas, 4 áreas, 3 cenários)
├── start-backend.sh / start-frontend.sh
├── backend/
│   ├── database/script.sql
│   └── src/
│       ├── config/DatabaseConnection.ts          # Singleton: pg.Pool, query<T>, withTransaction, executeSqlScript
│       ├── models/DomainModels.ts                # modelos, DTOs e ApiException
│       ├── repositories/CatalogoRepository.ts, CenarioRepository.ts
│       ├── services/CatalogoService.ts, CenarioService.ts, LifeTableMathEngine.ts
│       ├── controllers/CatalogoController.ts, CenarioController.ts, AnaliseEcologicaController.ts
│       ├── middlewares/ErrorHandlerMiddleware.ts
│       ├── routes/ApiRouter.ts
│       ├── scripts/seedDatabase.ts
│       ├── AppServer.ts
│       └── server.ts
└── tabela-de-vida/src/app/
    ├── life-table.models.ts · culturas-pragas.models.ts · life-table.math.ts
    ├── life-table.service.ts · selecao-context.service.ts
    └── components/
        ├── tela-inicial-selecao.component.ts   # RF001–RF003
        ├── cenarios-analiticos.component.ts    # RF004–RF005 (Aba 0)
        ├── coleta-dados.component.ts           # RF006 (Aba 1)
        ├── mapa-coleta.component.ts            # RF007–RF008
        ├── importar-modal.component.ts         # RF009
        ├── tabela-vida.component.ts            # RF010 (Aba 2)
        ├── tabela-media.component.ts           # RF011 (Aba 3)
        ├── matriz-k.component.ts               # RF012 (Aba 4)
        ├── correlacao-regressao.component.ts   # RF013–RF014 (Aba 5)
        ├── graficos-estagio-critico.component.ts # RF015–RF016 (Aba 6)
        └── ranking-criticidade.component.ts    # RF017–RF018 (Aba 7)
```

## Endpoints REST (Tabela 43 do DERS)

| Método | Rota | Operação |
|---|---|---|
| GET | `/api/health` | Status do servidor e do PostgreSQL |
| POST | `/api/database/seed` | Reaplica o `script.sql` |
| GET | `/api/catalogo/culturas` · `/culturas/:id` · `/pragas/:id` · `/areas-unirv` · `/usuarios` | Catálogos |
| GET | `/api/cenarios` · `/api/cenarios/:id` | Lista completa · cenário com análise ecológica |
| POST | `/api/cenarios` | Cria cenário (T talhões × A amostras, dados demo ou zerados) |
| PUT | `/api/cenarios/:id` | Edita nome, responsável, data/hora, observações e modo 100rx |
| POST | `/api/cenarios/:id/ativar` | Ativa o cenário (botão **Abrir Coleta**) |
| PUT | `/api/cenarios/:id/coleta` | Sincroniza fases, talhões, amostras e contagens (transação) |
| PATCH | `/api/cenarios/:id/talhoes/:num/contagem` | Atualiza uma célula da matriz |
| PATCH | `/api/cenarios/:id/talhoes/:num/amostras/:idx` | Ajuste fino de lat/lng de uma amostra |
| POST | `/api/cenarios/:id/talhoes/:num/mover-regiao` | Translada o talhão para a coordenada clicada |
| POST | `/api/cenarios/:id/duplicar` | Clona o cenário inteiro em uma transação |
| DELETE | `/api/cenarios/:id` | Exclui em cascata (o último cenário não pode ser excluído: HTTP 400, RN006) |
| POST | `/api/analise/calcular` | Executa o `LifeTableMathEngine` sobre um payload |

Todas as consultas usam parâmetros posicionais (`$1, $2…`). Escritas em mais de uma tabela rodam em `BEGIN/COMMIT/ROLLBACK`.
Os erros voltam em JSON com `status`, `erro` e `timestamp`.

## Fórmulas e convenção de Lx

O motor implementa `dx = Lx − Lx+1`, `lx = 100·Lx/L0`, `100qx = 100·dx/Lx`, `Sx = Lx+1/Lx`,
`kx = log10 Lx − log10 Lx+1` (zero quando algum valor é ≤ 0), `K = Σkx` e `MIx = Lfinal·100qx/(100 − 100qx)`.
A mortalidade real tem os dois modos do RN015: padrão ecológico `100·dx/L0` e planilha encadeada.

Sobre Lx, o enunciado e a planilha `dados.xlsx` divergem, por isso a tela tem uma chave **Lx** na Aba 2:
- **Acumulado (padrão):** convenção da planilha do professor, `Lx = Σ das contagens da fase x e de todas as seguintes`.
  Reproduz exatamente as colunas lx, dx, 100qx e k da `dados.xlsx` (Talhão 1: Lx = 101, 64, 61, 57, 36, 36; k(Ov) = 0,1981).
- **Soma da fase (RN010 literal):** `Lx = Σ das contagens apenas da fase x`. Com os dados do script, algumas transições
  ficam com dx e k negativos.

## Testes

- **Plano de testes do professor (TP-2026-WEB-01, `suites_de_testes_azure.pdf`):** `sistema/testes/plano_testes_azure.py`
  executa as 12 suítes (TS-01 a TS-12) no navegador contra o sistema real e confere a persistência pela API.
  Resultado atual: **46/46 passos aprovados**. Com backend e frontend rodando:
  `pip install playwright && python -m playwright install chromium && python sistema/testes/plano_testes_azure.py`.
  O script cria e apaga cenários e restaura a carga inicial ao terminar.
- **Testes unitários do motor:** `cd sistema/tabela-de-vida && npm test` (conferem Lx, kx, Pearson, ANOVA e Σbi
  com a planilha `dados.xlsx`).

## Estatística das Abas 4 a 7

Tudo é calculado pelo `LifeTableMathEngine` (backend, devolvido em `GET /api/cenarios/:id` e `POST /api/analise/calcular`)
e pelo espelho `life-table.math.ts` no frontend, que recalcula as abas via Signals a cada edição.

- **Matriz de k (RF012):** kx de cada talhão por fase e Ktotal; rodapé com Σ, média, desvio padrão amostral (n − 1),
  `EP = s/√n` e `%K = 100·k̄x/K̄`.
- **Correlação (RF013):** matriz triangular de Pearson entre as fases e Ktotal; para cada fase × Ktotal,
  `t = r·√((n − 2)/(1 − r²))` com gl = n − 2 e valor-p bilateral exato (função beta incompleta).
- **ANOVA (RF014):** regressão `k̂x = a + b·Ktotal` com R, R², R² ajustado, erro padrão, quadro de ANOVA
  (gl, SQ, QM, F, p) e coeficientes com erro padrão, t, p e IC 95 %.
- **Estágio crítico (RF015–RF016):** maior bi de Podoler & Rogers (Σbi = 1), barras de bi, flutuação de kx × Ktotal
  por talhão (Varley & Gradwell) e dispersão com reta ajustada, todos em SVG com `viewBox`.
- **Ranking (RF017–RF018):** pódio e tabela hierárquica por quatro critérios: bi + r, MIx, 1/Sx e R²/F.

Conferência com a `dados.xlsx` (abas "FASE DE MORTALIDADE", "correlacao", "Ovo" e "N3"): r(Ov × K) = 0,7005;
regressão de Ovo com b = 0,4391, F = 7,7062, p = 0,0241 e IC 95 % de b = [0,0743; 0,8038]; regressão de N3 com
F = 1,1366 e p = 0,3175. Os testes em `src/app/app.spec.ts` (`npm test`) verificam esses valores.

## Telas

0. Central de Cenários · 1. Coleta & Amostras (grade + mapa Leaflet) · 2. Tabela de Vida por Talhão · 3. Tabela Média & MI ·
4. Matriz de k · 5. Correlação & ANOVA · 6. Gráficos do Estágio Crítico · 7. Ranking de Criticidade.
Assistente de 3 etapas no botão **+ Nova Coleta** e importação TSV no botão **Importar Planilha / TSV** do cabeçalho.
