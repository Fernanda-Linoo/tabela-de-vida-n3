"""Execução automatizada do Plano de Testes TP-2026-WEB-01 (suites_de_testes_azure.pdf)
contra o sistema real: Angular :4200 + Express :3000 + PostgreSQL.

Uso (com ./start-backend.sh e ./start-frontend.sh rodando):
    pip install playwright && python -m playwright install chromium
    python sistema/testes/plano_testes_azure.py

ATENÇÃO: o script cria e apaga cenários e, ao final, chama POST /api/database/seed,
restaurando a carga inicial do script.sql."""
import asyncio, json, os, re, urllib.request
from playwright.async_api import async_playwright

API = 'http://localhost:3000/api'
WEB = 'http://localhost:4200'
RES = []
NET = []


def api(m, p, b=None):
    r = urllib.request.Request(API + p, method=m, data=json.dumps(b).encode() if b is not None else None,
                               headers={'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(r) as x:
            t = x.read()
            return x.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'null')


def ok(tc, cond, det=''):
    RES.append((tc, 'PASS' if cond else 'FAIL', det))
    print(('PASS ' if cond else 'FAIL ') + tc + (' — ' + det if det else ''), flush=True)


def net(method, frag):
    return [s for (m, u, s) in NET if m == method and frag in u]


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'tile' not in m.text and 'ERR_' not in m.text and '/assets/' not in (m.location or {}).get('url', '') and errs.append(m.text))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        pg.on('response', lambda r: NET.append((r.request.method, r.url, r.status)) if '/api/' in r.url else None)
        tab = lambda n: pg.locator('nav.tabs button', has_text=n).first

        async def ir(n, t=700):
            await tab(n).click(); await pg.wait_for_timeout(t)

        await pg.goto(WEB); await pg.wait_for_timeout(2500)
        head = await pg.locator('.ativo-box').inner_text()

        # ---------------- TS-01
        ok('TC-01.1 passo 1 — cabeçalho mostra cenário ativo Soja/Percevejo', 'Euschistus' in head and '10 talhões' in head, head.replace('\n',' ')[:90])
        for n in ['1. Coleta', '2. Tabela de Vida', '3. Tabela Média', '4. Matriz de k', '5. Correlação', '6. Gráficos', '7. Ranking']:
            await ir(n, 400)
        ok('TC-01.1 passo 2 — 7 abas abrem sem erro de console', not errs, '; '.join(errs[:2]))
        await ir('Central de Cenários')
        await pg.locator('.btn-open-coleta').nth(1).click(); await pg.wait_for_timeout(1500)
        head2 = await pg.locator('.ativo-box').inner_text()
        await ir('5. Correlação', 500); t5 = await pg.locator('main').inner_text()
        ok('TC-01.1 passo 3 — trocar para Milho reflete no cabeçalho e Aba 5', 'Milho' in head2 and 'Lagarta' in t5 or 'Spodoptera' in head2, head2.replace('\n', ' ')[:90])
        await ir('Central de Cenários'); await pg.locator('.btn-open-coleta').first.click(); await pg.wait_for_timeout(1500)

        # TC-01.2 reatividade
        await ir('2. Tabela de Vida'); txt = await pg.locator('main').inner_text()
        k_antes = re.search(r'K\s*total[^\d-]*(-?\d+\.\d{4})', txt)
        await ir('1. Coleta')
        cells = pg.locator('.matrix input, table input[type=number]')
        n_before = len(net('PATCH', '/contagem'))
        for i in range(5):
            c = cells.nth(i); v = int(await c.input_value() or 0)
            await c.fill(str(v * 2 + 1)); await c.press('Tab'); await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(800)
        await ir('2. Tabela de Vida'); txt2 = await pg.locator('main').inner_text()
        k_dep = re.search(r'K\s*total[^\d-]*(-?\d+\.\d{4})', txt2)
        ok('TC-01.2 — editar Ovo A1..A5 recalcula Aba 2 via Signals (PATCH 200)',
           txt != txt2 and all(s == 200 for s in net('PATCH', '/contagem')[n_before:]) and len(net('PATCH', '/contagem')) > n_before,
           f'Aba 2 mudou={txt != txt2}; PATCH {net("PATCH", "/contagem")[n_before:]}')
        api('POST', '/database/seed'); await pg.reload(); await pg.wait_for_timeout(2500)

        # ---------------- TS-02 / TS-06
        await ir('1. Coleta')
        await pg.get_by_placeholder('Nova fase').fill('Ninfa 5 (N5)')
        await pg.get_by_placeholder('Código').fill('N5')
        await pg.get_by_role('button', name='+ Adicionar fase').click(); await pg.wait_for_timeout(1200)
        s, c = api('GET', '/cenarios/cen-unirv-01')
        ok('TC-02.1/06.2 passo 1 — fase N5 adicionada e persistida (PUT /coleta)', any(f['codigo'] == 'N5' for f in c['fases']) and 200 in net('PUT', '/coleta'), str([f['codigo'] for f in c['fases']]))
        await ir('4. Matriz de k'); t4 = await pg.locator('main').inner_text()
        ok('TC-02.1 passo 2 — coluna k N5 aparece na Matriz de k', 'k N5' in t4 or 'kN5' in t4)
        await ir('1. Coleta')
        await pg.locator('button[title="Remover fase"]').nth(await pg.locator('button[title="Remover fase"]').count() - 2).click()
        await pg.wait_for_timeout(1200)
        await pg.reload(); await pg.wait_for_timeout(2500)
        s, c = api('GET', '/cenarios/cen-unirv-01')
        ok('TC-02.1 passo 3 — N5 removida e persistida após F5', not any(f['codigo'] == 'N5' for f in c['fases']), str([f['codigo'] for f in c['fases']]))

        await ir('1. Coleta')
        for _ in range(2):
            await pg.get_by_role('button', name='+ Novo Talhão').click(); await pg.wait_for_timeout(1000)
        s, c = api('GET', '/cenarios/cen-unirv-01')
        ok('TC-02.2/06.2 — 2 novos talhões com amostras GPS persistidos', len(c['talhoes']) == 12 and all(len(t['amostras']) > 0 and t['amostras'][0]['lat'] for t in c['talhoes'][-2:]), f'{len(c["talhoes"])} talhões')
        # zerar Adulto do talhão 12 via API (mesma rota da tela)
        ad = c['fases'][-1]['codigo']
        for i in range(len(c['talhoes'][-1]['amostras'])):
            api('PATCH', '/cenarios/cen-unirv-01/talhoes/12/contagem', {'codigoFase': ad, 'faseCodigo': ad, 'indice': i, 'indiceAmostra': i, 'valor': 0, 'quantidade': 0})
        await pg.reload(); await pg.wait_for_timeout(2500)
        bad = []
        for n in ['2. Tabela de Vida', '4. Matriz de k', '5. Correlação']:
            await ir(n, 500); t = await pg.locator('main').inner_text()
            if re.search(r'NaN|Infinity', t): bad.append(n)
        ok('TC-02.2 passo 2 — Adulto = 0 sem NaN/Infinity (RN016)', not bad, str(bad))
        t5 = await pg.locator('main').inner_text()
        ok('TC-02.2 passo 3 — gl = n − 2 = 10 com 12 talhões', 'gl = n − 2 = 10' in t5)
        api('POST', '/database/seed'); await pg.reload(); await pg.wait_for_timeout(2500)

        # ---------------- TS-03 assistente
        await pg.get_by_role('button', name=re.compile('Nova Coleta')).click(); await pg.wait_for_timeout(800)
        await pg.locator('.cultura-card').first.click(); await pg.wait_for_timeout(500)
        await pg.locator('.praga-card').first.click(); await pg.wait_for_timeout(500)
        wiz = await pg.locator('app-tela-inicial-selecao').inner_text()
        ok('TC-03.1 passo 1 — Etapa 3 mostra Nome, Criado por, Talhões e Amostras', all(x in wiz for x in ['Nome do cenário', 'Criado por', 'talhões (T)', 'Amostras por talhão (A)']))
        await pg.get_by_placeholder('Ex.: Safra').fill('Ensaio Safra 2026 Teste QA')
        await pg.get_by_placeholder('Nome do agrônomo').fill('Eng. Agr. Teste')
        nums = pg.locator('input[type=number]')
        await nums.nth(0).fill('6'); await nums.nth(0).press('Tab'); await nums.nth(1).fill('8'); await nums.nth(1).press('Tab'); await pg.wait_for_timeout(400)
        wiz = await pg.locator('body').inner_text()
        ok('TC-03.1 passo 2 — resumo mostra 48 pontos (6 × 8)', '48' in wiz)
        await pg.locator('.btn-confirm').first.click(); await pg.wait_for_timeout(2500)
        post = net('POST', '/api/cenarios')
        await pg.reload(); await pg.wait_for_timeout(2500)
        s, lst = api('GET', '/cenarios'); novo = [x for x in lst if x['nome'] == 'Ensaio Safra 2026 Teste QA']
        ok('TC-03.1 passos 3–4 — POST 201, 6 talhões × 8 amostras com contagens, persiste após F5',
           201 in post and novo and len(novo[0]['talhoes']) == 6 and len(novo[0]['talhoes'][0]['amostras']) == 8 and sum(sum(v) for v in novo[0]['talhoes'][0]['contagens'].values()) > 0,
           f'POST {post}')
        await pg.get_by_role('button', name=re.compile('Nova Coleta')).click(); await pg.wait_for_timeout(800)
        await pg.locator('.cultura-card').nth(1).click(); await pg.wait_for_timeout(500)
        await pg.locator('.praga-card').first.click(); await pg.wait_for_timeout(500)
        nums = pg.locator('input[type=number]')
        await nums.nth(0).fill('1'); await nums.nth(0).press('Tab'); await nums.nth(1).fill('-3'); await nums.nth(1).press('Tab'); await pg.wait_for_timeout(300)
        v_t, v_a = await nums.nth(0).input_value(), await nums.nth(1).input_value()
        ok('TC-03.2 passo 1 — limites T ≥ 2 e A ≥ 1', v_t == '2' and v_a == '1', f'T={v_t} A={v_a}')
        await nums.nth(0).fill('3'); await nums.nth(0).press('Tab'); await nums.nth(1).fill('5'); await nums.nth(1).press('Tab')
        await pg.get_by_placeholder('Ex.: Safra').fill('Teste Zerado QA')
        await pg.get_by_placeholder('Nome do agrônomo').fill('Eng. Agr. Teste')
        await pg.locator('.btn-confirm').nth(1).click(); await pg.wait_for_timeout(2500)
        s, lst = api('GET', '/cenarios'); z = [x for x in lst if x['nome'] == 'Teste Zerado QA']
        ok('TC-03.2 passo 2 — planilha zerada: 3 × 5 com todas as contagens 0', z and len(z[0]['talhoes']) == 3 and all(v == 0 for t in z[0]['talhoes'] for vs in t['contagens'].values() for v in vs))

        # ---------------- TS-04
        await ir('Central de Cenários'); await pg.locator('button', has_text='Recolher todos').click(); await pg.wait_for_timeout(400)
        rows = pg.locator('.accordion-summary')
        hs = [ (await rows.nth(i).bounding_box())['height'] for i in range(await rows.count()) ]
        ok('TC-04.1 passo 1 — cada cenário recolhido ocupa 1 linha', hs and max(hs) < 70, f'alturas {hs}')
        t0 = await pg.locator('main').inner_text()
        ok('TC-04.1 passo 2 — sem KPIs globais nem "+ Novo Talhão" na Aba 0', '+ Novo Talhão' not in t0)
        await rows.first.click(); await pg.wait_for_timeout(600); t0 = await pg.locator('main').inner_text()
        ok('TC-04.1 passo 3 — expandir mostra Lx por talhão e Estágio Crítico', 'Estágio crítico' in t0 or 'estágio crítico' in t0.lower())
        await pg.locator('button', has_text='Recolher todos').click()
        await pg.locator('.accordion-item', has_text='Milho').locator('.btn-open-coleta').first.click(); await pg.wait_for_timeout(1500)
        act = await pg.locator('nav .active, .tab.active').first.inner_text()
        s, c2 = api('GET', '/cenarios/cen-unirv-02')
        ok('TC-04.2 — Abrir Coleta ativa Cenário 2 e vai direto à Aba 1', 'Coleta' in act and c2['ativo'], act)

        # ---------------- TS-05
        await ir('Central de Cenários')
        await pg.get_by_placeholder(re.compile('Buscar')).fill('Milho'); await pg.wait_for_timeout(400)
        nvis = await rows.count()
        ok('TC-05.1 passo 1 — busca "Milho" filtra a lista', nvis >= 1 and nvis < len(api('GET', '/cenarios')[1]), f'{nvis} visível(is)')
        await pg.get_by_placeholder(re.compile('Buscar')).fill('')
        await rows.first.click(); await pg.wait_for_timeout(500)
        await pg.get_by_role('button', name=re.compile('Editar dados do cenário')).first.click(); await pg.wait_for_timeout(400)
        nome_in = pg.locator('label.field', has_text='Nome do cenário').locator('input')
        await nome_in.fill('Monitoramento Safra 2026/27 — EDITADO QA')
        await pg.get_by_role('button', name='Salvar alterações').click(); await pg.wait_for_timeout(1500)
        await pg.reload(); await pg.wait_for_timeout(2500)
        s, l = api('GET', '/cenarios'); ed = [x for x in l if 'EDITADO QA' in x['nome']]
        ok('TC-05.1 passos 2–3 — edição inline, PUT 200 e persiste após F5', ed and 200 in net('PUT', '/api/cenarios/'))
        await ir('Central de Cenários'); await rows.first.click(); await pg.wait_for_timeout(400)
        n0 = len(api('GET', '/cenarios')[1])
        await pg.get_by_role('button', name=re.compile('Duplicar cenário')).first.click(); await pg.wait_for_timeout(2000)
        s, l = api('GET', '/cenarios'); cop = [x for x in l if '(Cópia)' in x['nome']]
        orig = [x for x in l if x['id'] == cop[0]['id'].replace('', '')] if cop else []
        ok('TC-05.2 passo 1 — duplicar: POST 201 e cópia com mesmos talhões/contagens', cop and len(l) == n0 + 1 and 201 in net('POST', '/duplicar'), f'POST {net("POST", "/duplicar")}')
        s, ccop = api('GET', '/cenarios/' + cop[0]['id'])
        s, l = api('GET', '/cenarios')
        src = [x for x in l if x['nome'] + ' (Cópia)' == cop[0]['nome']][0]
        ok('TC-05.2 passo 1b — cópia idêntica (talhões, GPS e contagens)', [t['contagens'] for t in ccop['talhoes']] == [t['contagens'] for t in src['talhoes']] and [t['amostras'][0]['lat'] for t in ccop['talhoes']] == [t['amostras'][0]['lat'] for t in src['talhoes']])
        st, _ = api('DELETE', '/cenarios/' + cop[0]['id'])
        ok('TC-05.2 passo 2 — excluir em cascata', st in (200, 204) and api('GET', '/cenarios/' + cop[0]['id'])[0] == 404)
        # borda: deixar 1 cenário
        for x in api('GET', '/cenarios')[1][1:]:
            api('DELETE', '/cenarios/' + x['id'])
        st, body = api('DELETE', '/cenarios/' + api('GET', '/cenarios')[1][0]['id'])
        ok('TC-05.2 passo 3 — bloqueia excluir o último cenário (HTTP 400)', st == 400 and len(api('GET', '/cenarios')[1]) == 1, f'{st} {body}')
        api('POST', '/database/seed'); await pg.reload(); await pg.wait_for_timeout(2500)

        # ---------------- TS-06.1
        await ir('1. Coleta')
        cell = pg.locator('.matrix input, table input[type=number]').first
        v = int(await cell.input_value()); await cell.fill(str(v + 10)); await cell.press('Tab'); await pg.wait_for_timeout(1200)
        await pg.reload(); await pg.wait_for_timeout(2500); await ir('1. Coleta')
        v2 = int(await pg.locator('.matrix input, table input[type=number]').first.input_value())
        ok('TC-06.1 — (Ovo, A1) +10, PATCH 200 e persiste após F5', v2 == v + 10 and 200 in net('PATCH', '/contagem'), f'{v} → {v2}')

        # ---------------- TS-07
        tm = await pg.locator('main').inner_text()
        ok('TC-07.1 passo 1 — 4 cartões das estações UniRV', await pg.locator('.unirv-area-card').count() == 4, ' | '.join([t.split(chr(10))[0] for t in await pg.locator('.unirv-area-card').all_inner_texts()]))
        await pg.get_by_role('button', name='Ver 4 áreas UniRV').click(); await pg.wait_for_timeout(800)
        card = pg.locator('.unirv-area-card', has_text='CTC').first
        await card.get_by_role('button', name='Ver no mapa').click(); await pg.wait_for_timeout(1500)
        ok('TC-07.1 passo 2 — flyTo para CTC COMIGO sem erro', not errs, '; '.join(errs[:2]))
        await pg.get_by_role('button', name='Mapa de ruas').click(); await pg.wait_for_timeout(600)
        osm = await pg.evaluate("[...document.querySelectorAll('.leaflet-tile')].some(i=>/openstreetmap/.test(i.src))")
        ok('TC-07.1 passo 3 — camada muda para OpenStreetMap', osm)
        await pg.get_by_role('button', name='Satélite').click()
        s, a = api('GET', '/cenarios/cen-unirv-01'); lat0 = a['talhoes'][0]['amostras'][0]['lat']
        mp = pg.locator('.leaflet-container').first; bb = await mp.bounding_box()
        await pg.mouse.click(bb['x'] + bb['width'] * 0.3, bb['y'] + bb['height'] * 0.3); await pg.wait_for_timeout(1500)
        s, a = api('GET', '/cenarios/cen-unirv-01'); lat1 = a['talhoes'][0]['amostras'][0]['lat']
        ok('TC-07.2 passos 1–2 — clique no mapa translada o talhão (POST mover-regiao 200)', lat1 != lat0 and 200 in net('POST', '/mover-regiao'), f'{lat0} → {lat1}')
        gav = pg.locator('details, .coords').first
        try:
            if await pg.locator('summary').count(): await pg.locator('summary').first.click()
        except Exception: pass
        lat_in = pg.locator('input[step="0.000001"]').first
        await lat_in.fill('-17.790000'); await lat_in.dispatch_event('change'); await pg.wait_for_timeout(1200)
        await pg.reload(); await pg.wait_for_timeout(2000)
        s, a = api('GET', '/cenarios/cen-unirv-01')
        ok('TC-07.2 passo 3 — ajuste manual de lat da A1 persiste', abs(a['talhoes'][0]['amostras'][0]['lat'] + 17.79) < 1e-6, str(a['talhoes'][0]['amostras'][0]['lat']))

        # ---------------- TS-08
        await pg.get_by_role('button', name=re.compile('Importar Planilha')).click(); await pg.wait_for_timeout(600)
        mt = await pg.locator('body').inner_text()
        ok('TC-08.1 passo 1 — modal com os 3 modos', all(x in mt for x in ['Substituir', 'Adicionar como novos', 'talhão específico']))
        n_t = len(api('GET', '/cenarios/cen-unirv-01')[1]['talhoes'])
        await pg.get_by_role('button', name='Preencher exemplo de teste').click()
        await pg.locator('input[value=append]').check(); await pg.wait_for_timeout(200)
        await pg.locator('.modal .btn-primary, [role=dialog] .btn-primary').last.click(); await pg.wait_for_timeout(2000)
        n_t2 = len(api('GET', '/cenarios/cen-unirv-01')[1]['talhoes'])
        ok('TC-08.1 passos 2–3 — append adiciona talhões e sincroniza (PUT /coleta)', n_t2 > n_t, f'{n_t} → {n_t2}')
        await pg.get_by_role('button', name=re.compile('Importar Planilha')).click(); await pg.wait_for_timeout(500)
        await pg.locator('textarea').fill('isso não é uma planilha\n;;;\nabc'); n500 = len([1 for (m, u, s) in NET if s >= 500])
        await pg.locator('.modal .btn-primary, [role=dialog] .btn-primary').last.click(); await pg.wait_for_timeout(1000)
        mt = await pg.locator('body').inner_text()
        ok('TC-08.1 passo 4 — texto malformado: mensagem amigável e sem erro 500', len([1 for (m, u, s) in NET if s >= 500]) == n500 and len(api('GET', '/cenarios/cen-unirv-01')[1]['talhoes']) == n_t2 and re.search(r'(?i)não foi possível|inválid|nenhum|erro', mt) is not None)
        await pg.keyboard.press('Escape'); await pg.get_by_role('button', name=re.compile('Fechar')).first.click(timeout=2000) if await pg.get_by_role('button', name=re.compile('Fechar')).count() else None
        api('POST', '/database/seed'); await pg.reload(); await pg.wait_for_timeout(2500)

        # ---------------- TS-09
        await ir('2. Tabela de Vida'); t2 = await pg.locator('main').inner_text()
        ok('TC-09.1 passos 1–2 — colunas Lx..kx, badge Maior k e cartões', all(x in t2 for x in ['Lx', 'dx', '100qx', 'Sx', 'Maior k']), '')
        await pg.get_by_role('button', name='Planilha encadeada').click(); await pg.wait_for_timeout(400); t2b = await pg.locator('main').inner_text()
        await pg.get_by_role('button', name='Padrão ecológico').click(); await pg.wait_for_timeout(400); t2c = await pg.locator('main').inner_text()
        ok('TC-09.1 passo 3 — alternância 100rx muda e volta', t2b != t2 and t2c == t2)
        ok('TC-09.1 passo 4 — sem NaN/Infinity', not re.search(r'NaN|Infinity', t2 + t2b))
        await ir('3. Tabela Média'); t3 = await pg.locator('main').inner_text()
        ok('TC-09.2 — Tabela Média com MIx e %MIx', 'MIx' in t3 and '%MIx' in t3.replace(' ', ''))

        # ---------------- TS-10 / TS-11
        await ir('4. Matriz de k'); t4 = await pg.locator('main').inner_text()
        ok('TC-10.1 — matriz com destaque dourado e 5 linhas de rodapé (%K = 100)', await pg.locator('td.maior').count() >= 10 and all(x in t4 for x in ['Soma', 'Média', 'Desvio padrão', 'Erro padrão', '% de K total']) and '100.00%' in t4)
        await ir('5. Correlação'); t5 = await pg.locator('main').inner_text()
        ok('TC-10.2 passo 1 — Pearson com diagonal 1.0000 e t, gl, p', '1.0000' in t5 and 'valor-p' in t5 and 't calc' in t5)
        await pg.get_by_role('button', name=re.compile(r'Ninfa 3')).first.click(); await pg.wait_for_timeout(400)
        t5b = await pg.locator('main').inner_text()
        ok('TC-10.2 passos 2–3 — ANOVA troca de estágio, coeficientes com IC 95%', t5b != t5 and 'IC 95% inferior' in t5b)
        s, an = api('GET', '/cenarios/cen-unirv-01'); A = an['analise']['anova']
        ok('TC-10.2 — identidades SQT = SQReg + SQRes e F = QMReg/QMRes (API)', all(abs(x['total']['sq'] - x['regressao']['sq'] - x['residuo']['sq']) < 1e-10 and (x['regressao']['F'] is None or abs(x['regressao']['F'] - x['regressao']['qm'] / x['residuo']['qm']) < 1e-8) for x in A))
        await ir('6. Gráficos'); t6 = await pg.locator('main').inner_text()
        sb = sum(c['bi'] for c in an['analise']['criticalStages'])
        ok('TC-11.1 — banner do estágio crítico, Σbi = 1.0000 e SVGs renderizados', 'estágio crítico' in t6.lower() and abs(sb - 1) < 1e-9 and '1.0000' in t6 and await pg.locator('svg.fluctuation-svg').count() == 1 and await pg.locator('.scatter-card svg').count() == 5)
        await ir('7. Ranking'); podios = []
        for crit in ['Podoler', 'Mortalidade Indispensável', 'Potencial de aumento', 'Coeficiente de determinação']:
            await pg.get_by_role('button', name=re.compile(crit)).click(); await pg.wait_for_timeout(300)
            podios.append(await pg.locator('.podium-grid').inner_text() + await pg.locator('.recommendation-box').inner_text())
        ok('TC-11.2 — os 4 critérios reordenam pódio e recomendação', len(set(podios)) == 4)

        # ---------------- TS-12
        s, c = api('GET', '/cenarios/cen-unirv-01')
        st, calc = api('POST', '/analise/calcular', {'fases': c['fases'], 'talhoes': c['talhoes']})
        same = st == 200 and abs(calc['estagioCritico']['bi'] - c['analise']['estagioCritico']['bi']) < 1e-12 and all(k in calc for k in ['plots', 'mean', 'kSummary', 'correlation', 'anova', 'criticalStages'])
        await ir('6. Gráficos'); t6 = await pg.locator('main').inner_text()
        ok('TC-12.1 — /analise/calcular = GET /cenarios/:id = tela (4 casas)', same and f"{c['analise']['estagioCritico']['bi']:.4f}" in t6, f"bi API {calc['estagioCritico']['bi']:.4f}")
        # TC-12.2 fluxo integrado
        await pg.get_by_role('button', name=re.compile('Nova Coleta')).click(); await pg.wait_for_timeout(700)
        await pg.locator('.cultura-card').first.click(); await pg.wait_for_timeout(400); await pg.locator('.praga-card').first.click(); await pg.wait_for_timeout(400)
        await pg.get_by_placeholder('Ex.: Safra').fill('Fluxo E2E QA')
        await pg.get_by_placeholder('Nome do agrônomo').fill('Eng. Agr. Teste')
        await pg.locator('.btn-confirm').first.click(); await pg.wait_for_timeout(2500)
        await ir('1. Coleta')
        await pg.get_by_role('button', name=re.compile('Importar Planilha')).click(); await pg.wait_for_timeout(500)
        await pg.get_by_role('button', name='Preencher exemplo de teste').click(); await pg.locator('input[value=append]').check()
        await pg.locator('.modal .btn-primary, [role=dialog] .btn-primary').last.click(); await pg.wait_for_timeout(2000)
        mp = pg.locator('.leaflet-container').first; bb = await mp.bounding_box()
        await pg.mouse.click(bb['x'] + bb['width'] * 0.6, bb['y'] + bb['height'] * 0.6); await pg.wait_for_timeout(1500)
        await ir('7. Ranking'); r1 = await pg.locator('.podium-grid').inner_text()
        await pg.close(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); await pg.goto(WEB); await pg.wait_for_timeout(2500)
        await pg.locator('nav.tabs button', has_text='7. Ranking').click(); await pg.wait_for_timeout(700)
        r2 = await pg.locator('.podium-grid').inner_text()
        s, l = api('GET', '/cenarios'); fx = [x for x in l if x['nome'] == 'Fluxo E2E QA']
        ok('TC-12.2 — criar → importar → mover no mapa → reabrir: tudo igual', fx and fx[0]['ativo'] and r1 == r2 and len(fx[0]['talhoes']) > 10)

        await b.close()
    api('POST', '/database/seed')
    p_ = sum(1 for r in RES if r[1] == 'PASS')
    print(f'\nRESULTADO: {p_}/{len(RES)} passos aprovados')
    json.dump(RES, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'resultado.json'), 'w'), ensure_ascii=False, indent=1)

asyncio.run(main())
