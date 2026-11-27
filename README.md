# Sistema Web de Tabela de Vida Ecológica e Análise de Fator-Chave — UniRV

Trabalho da N3 de **ESW239 — Desenvolvimento de Software para Web** (Prof. Me. Sergio Souza Novak).
**Entrega inicial do sistema:** backend + frontend + banco cobrindo os requisitos **RF001 a RF011** do DERS.

| | |
|---|---|
| Aluna | Fernanda Oliveira Lino — matrícula 23207SFT013 |
| Backend | Node.js + TypeScript + Express, em classes (`/sistema/backend`, porta 3000) |
| Frontend | Angular 22 standalone + Signals + HttpClient + Leaflet (`/sistema/tabela-de-vida`, porta 4200) |
| Banco | PostgreSQL 14+ (`/sistema/script.sql`) |

## Como executar

Pré-requisitos: **Node.js 20+** e **PostgreSQL 14+** rodando localmente.

```bash
cd sistema
./start-backend.sh     # 1º terminal — cria .env, o banco e aplica o script.sql se necessário; sobe a API em :3000
./start-frontend.sh    # 2º terminal — sobe o Angular em http://localhost:4200
```

Por padrão o backend conecta em `postgres:postgres@localhost:5432/tabela_vida`. Para outro usuário ou senha,
edite `sistema/backend/.env` (criado a partir de `.env.example` na primeira execução).
Para restaurar a carga inicial: `POST http://localhost:3000/api/database/seed` ou `npm run seed` dentro de `backend/`.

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
        └── tabela-media.component.ts           # RF011 (Aba 3)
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
| DELETE | `/api/cenarios/:id` | Exclui em cascata (bloqueia a exclusão do último cenário) |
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

## Telas

0. Central de Cenários · 1. Coleta & Amostras (grade + mapa Leaflet) · 2. Tabela de Vida por Talhão · 3. Tabela Média & MI.
Assistente de 3 etapas no botão **+ Nova Coleta** e importação TSV no botão **Importar Planilha / TSV** do cabeçalho.

## Próxima entrega

As Abas 4 a 7 (Matriz de k, Correlação/ANOVA, Gráficos SVG e Ranking, RF012–RF018) aparecem desabilitadas no menu.
O `LifeTableMathEngine` já calcula o coeficiente angular de Podoler & Rogers, usado no diagnóstico do estágio crítico
na Central de Cenários.
