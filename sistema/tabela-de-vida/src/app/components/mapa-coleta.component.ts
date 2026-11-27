import { AfterViewInit, Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { LifeTableService } from '../life-table.service';
import { SelecaoContextService } from '../selecao-context.service';
import { UnirvExperimentalArea } from '../culturas-pragas.models';

type ModoVista = 'talhao' | 'todos' | 'areas';

/**
 * RF007–RF008 — Mapa Leaflet das 4 áreas experimentais da UniRV (GET /api/catalogo/areas-unirv),
 * polígonos dos talhões, marcadores A1..An, realocação de talhão por clique e ajuste fino de lat/lng.
 */
@Component({
  selector: 'app-mapa-coleta',
  imports: [FormsModule, DecimalPipe],
  template: `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h3>Georreferenciamento — Áreas Experimentais da UniRV</h3>
          <p>Rio Verde – GO · datum WGS84 · {{ plotAtual()?.nome ?? '—' }} em edição</p>
        </div>
        <div class="map-btn-group">
          <button class="btn btn-sm" [class.on]="vista() === 'talhao'" (click)="setVista('talhao')">Foco no talhão</button>
          <button class="btn btn-sm" [class.on]="vista() === 'todos'" (click)="setVista('todos')">Todos os talhões</button>
          <button class="btn btn-sm" [class.on]="vista() === 'areas'" (click)="setVista('areas')">Ver 4 áreas UniRV</button>
          <span class="sep"></span>
          <button class="btn btn-sm" [class.on]="camada() === 'sat'" (click)="setCamada('sat')">Satélite</button>
          <button class="btn btn-sm" [class.on]="camada() === 'ruas'" (click)="setCamada('ruas')">Mapa de ruas</button>
        </div>
      </div>

      <div class="unirv-areas">
        @for (a of selecao.areas(); track a.id) {
          <div class="unirv-area-card" [class.atual]="plotAtual()?.areaExperimentalId === a.id">
            <div class="area-nome">{{ a.nomeCurto }}</div>
            <div class="muted small">{{ a.dmsLat }} · {{ a.dmsLng }}@if (a.areaHa) { · {{ a.areaHa | number: '1.1-1' }} ha }</div>
            <div class="small"><strong>{{ talhoesPorArea()[a.id] ?? 0 }}</strong> talhão(ões) do cenário</div>
            <div class="area-acoes">
              <button class="btn btn-sm" (click)="voarPara(a)">Ver no mapa</button>
              <button class="btn btn-sm btn-open-coleta" (click)="moverParaArea(a)">Mover {{ plotAtual()?.nome }} para cá</button>
            </div>
          </div>
        }
      </div>

      <div class="click-banner" [class.off]="!modoClique()">
        <button class="btn btn-sm btn-click-region" (click)="modoClique.set(!modoClique())">
          {{ modoClique() ? '✓ Clique no mapa muda a região do talhão' : 'Ativar: clique no mapa muda a região do talhão' }}
        </button>
        <span>
          @if (modoClique()) { Clique em qualquer ponto do mapa para mover <strong>{{ plotAtual()?.nome }}</strong> (as amostras mantêm a dispersão relativa). }
          @else { Modo de realocação desativado — o mapa só navega. }
        </span>
      </div>

      <div #mapEl id="leaflet-coleta-map" [class.crosshair]="modoClique()"></div>

      <details class="coords-drawer">
        <summary>Coordenadas GPS das amostras de {{ plotAtual()?.nome }} (ajuste fino)</summary>
        <div class="coords-grid">
          @for (a of plotAtual()?.amostras ?? []; track a.indice) {
            <div class="coord">
              <span class="tag">A{{ a.indice + 1 }}</span>
              <input type="number" step="0.000001" [ngModel]="a.lat" (change)="editarCoord(a.indice, 'lat', $event)" />
              <input type="number" step="0.000001" [ngModel]="a.lng" (change)="editarCoord(a.indice, 'lng', $event)" />
            </div>
          }
        </div>
      </details>
    </section>
  `,
  styles: [`
    .map-btn-group { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
    .map-btn-group .on { background:var(--verde-700); color:#fff; border-color:var(--verde-700); }
    .sep { width:1px; height:22px; background:var(--linha); margin:0 4px; }
    .unirv-areas { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; margin-bottom:12px; }
    .unirv-area-card { border:1px solid var(--linha); border-radius:10px; padding:10px 12px; background:#fff; display:flex; flex-direction:column; gap:4px; }
    .unirv-area-card.atual { border-color:var(--ouro); box-shadow:inset 3px 0 0 var(--ouro); }
    .area-nome { font-weight:700; color:var(--verde-900); }
    .small { font-size:.8rem; }
    .area-acoes { display:flex; gap:6px; flex-wrap:wrap; margin-top:4px; }
    .click-banner { display:flex; gap:10px; align-items:center; padding:8px 10px; border-radius:8px; background:var(--verde-100); color:var(--verde-900); font-size:.86rem; margin-bottom:8px; flex-wrap:wrap; }
    .click-banner.off { background:#eef1ef; color:var(--tinta-2); }
    #leaflet-coleta-map { height:460px; border-radius:10px; border:1px solid var(--linha); }
    #leaflet-coleta-map.crosshair { cursor:crosshair; }
    .coords-drawer { margin-top:12px; }
    .coords-drawer summary { cursor:pointer; font-weight:600; color:var(--verde-800); }
    .coords-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(270px,1fr)); gap:6px 14px; margin-top:10px; }
    .coord { display:flex; gap:6px; align-items:center; }
    .coord input { width:110px; font-family:var(--mono); font-size:.82rem; padding:4px 6px; border:1px solid var(--linha); border-radius:6px; }
    .tag { width:34px; font-weight:700; color:var(--verde-700); font-size:.8rem; }
  `],
})
export class MapaColetaComponent implements AfterViewInit, OnDestroy {
  readonly service = inject(LifeTableService);
  readonly selecao = inject(SelecaoContextService);
  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');

  readonly vista = signal<ModoVista>('talhao');
  readonly camada = signal<'sat' | 'ruas'>('sat');
  readonly modoClique = signal(true);

  readonly plotAtual = computed(() => this.service.plots()[this.service.selectedPlotIndex()] ?? null);
  readonly talhoesPorArea = computed(() => {
    const m: Record<string, number> = {};
    for (const t of this.service.plots()) if (t.areaExperimentalId) m[t.areaExperimentalId] = (m[t.areaExperimentalId] ?? 0) + 1;
    return m;
  });

  private map: L.Map | null = null;
  private tiles: { sat: L.LayerGroup; ruas: L.TileLayer } | null = null;
  private areasLayer = L.layerGroup();
  private plotsLayer = L.layerGroup();

  constructor() {
    effect(() => {
      // redesenha quando cenário, talhão selecionado ou áreas mudarem
      const plots = this.service.plots();
      const idx = this.service.selectedPlotIndex();
      const areas = this.selecao.areas();
      if (this.map) this.desenhar(plots, idx, areas);
    });
  }

  ngAfterViewInit(): void {
    this.map = L.map(this.mapEl().nativeElement, { zoomControl: true }).setView([-17.776, -51.0], 12);
    const sat = L.layerGroup([
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Imagens © Esri, Maxar, Earthstar Geographics',
      }),
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
      }),
    ]);
    const ruas = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    });
    this.tiles = { sat, ruas };
    sat.addTo(this.map);
    this.areasLayer.addTo(this.map);
    this.plotsLayer.addTo(this.map);
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      if (!this.modoClique()) return;
      this.service.movePlotToCoordinates(this.service.selectedPlotIndex(), +e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6));
    });
    this.desenhar(this.service.plots(), this.service.selectedPlotIndex(), this.selecao.areas());
    setTimeout(() => this.map?.invalidateSize(), 150);
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  /** Quadrado aproximado da área (lado = √hectares) em graus. */
  private poligonoArea(a: UnirvExperimentalArea): L.LatLngExpression[] {
    const ladoM = Math.sqrt((a.areaHa ?? 100) * 10000);
    const dLat = ladoM / 2 / 111320;
    const dLng = ladoM / 2 / (111320 * Math.cos((a.latitude * Math.PI) / 180));
    return [
      [a.latitude - dLat, a.longitude - dLng],
      [a.latitude - dLat, a.longitude + dLng],
      [a.latitude + dLat, a.longitude + dLng],
      [a.latitude + dLat, a.longitude - dLng],
    ];
  }

  private desenhar(plots = this.service.plots(), idx = this.service.selectedPlotIndex(), areas = this.selecao.areas()): void {
    if (!this.map) return;
    this.areasLayer.clearLayers();
    this.plotsLayer.clearLayers();
    for (const a of areas) {
      L.polygon(this.poligonoArea(a), { color: '#d8a82a', weight: 2, dashArray: '6 6', fillOpacity: 0.05 })
        .bindTooltip(`<strong>${a.nomeCurto}</strong><br>${a.nome}`, { sticky: true })
        .addTo(this.areasLayer);
    }
    plots.forEach((p, i) => {
      if (!p.amostras.length) return;
      const lats = p.amostras.map((a) => a.lat);
      const lngs = p.amostras.map((a) => a.lng);
      const pad = 0.00012;
      const bounds = L.latLngBounds([Math.min(...lats) - pad, Math.min(...lngs) - pad], [Math.max(...lats) + pad, Math.max(...lngs) + pad]);
      const ativo = i === idx;
      L.rectangle(bounds, {
        color: ativo ? '#ffde59' : '#7fd1a8',
        weight: ativo ? 3 : 1.5,
        fillOpacity: ativo ? 0.18 : 0.08,
      })
        .bindTooltip(p.nome, { permanent: ativo, direction: 'top' })
        .on('click', (e) => {
          if (!this.modoClique()) {
            L.DomEvent.stopPropagation(e);
            this.service.selectedPlotIndex.set(i);
          }
        })
        .addTo(this.plotsLayer);
      if (ativo || this.vista() !== 'areas') {
        p.amostras.forEach((a) => {
          L.marker([a.lat, a.lng], {
            icon: L.divIcon({
              className: '',
              html: `<div class="sample-pin ${ativo ? 'ativo' : ''}">${a.indice + 1}</div>`,
              iconSize: [22, 22],
              iconAnchor: [11, 11],
            }),
            interactive: ativo,
          })
            .bindTooltip(`${p.nome} · A${a.indice + 1}<br>${a.lat.toFixed(6)}, ${a.lng.toFixed(6)}`)
            .addTo(this.plotsLayer);
        });
      }
    });
    this.enquadrar();
  }

  private enquadrar(): void {
    if (!this.map) return;
    const plots = this.service.plots();
    const atual = this.plotAtual();
    if (this.vista() === 'areas' || !plots.length) {
      const areas = this.selecao.areas();
      if (areas.length) this.map.fitBounds(L.latLngBounds(areas.flatMap((a) => this.poligonoArea(a) as L.LatLngTuple[])), { padding: [30, 30] });
      return;
    }
    const pts = (this.vista() === 'talhao' && atual ? [atual] : plots).flatMap((p) => p.amostras.map((a) => [a.lat, a.lng] as L.LatLngTuple));
    if (pts.length) this.map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 18 });
  }

  setVista(v: ModoVista): void {
    this.vista.set(v);
    this.desenhar();
  }

  setCamada(c: 'sat' | 'ruas'): void {
    if (!this.map || !this.tiles) return;
    this.camada.set(c);
    this.map.removeLayer(this.tiles.sat);
    this.map.removeLayer(this.tiles.ruas);
    (c === 'sat' ? this.tiles.sat : this.tiles.ruas).addTo(this.map);
  }

  voarPara(a: UnirvExperimentalArea): void {
    this.map?.flyToBounds(L.latLngBounds(this.poligonoArea(a) as L.LatLngTuple[]), { padding: [30, 30] });
  }

  moverParaArea(a: UnirvExperimentalArea): void {
    this.service.movePlotToCoordinates(this.service.selectedPlotIndex(), a.latitude, a.longitude);
  }

  editarCoord(indice: number, campo: 'lat' | 'lng', ev: Event): void {
    const valor = Number((ev.target as HTMLInputElement).value);
    const a = this.plotAtual()?.amostras.find((s) => s.indice === indice);
    if (!a || !Number.isFinite(valor)) return;
    const lat = campo === 'lat' ? valor : a.lat;
    const lng = campo === 'lng' ? valor : a.lng;
    this.service.updateSampleCoord(this.service.selectedPlotIndex(), indice, lat, lng);
  }
}
