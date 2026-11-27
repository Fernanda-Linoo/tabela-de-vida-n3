import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.config';
import { CulturaInfo, PragaInfo, UnirvExperimentalArea } from './culturas-pragas.models';

/** Carrega os catálogos (culturas/pragas e áreas da UniRV) e mantém a seleção do assistente. */
@Injectable({ providedIn: 'root' })
export class SelecaoContextService {
  private readonly http = inject(HttpClient);

  readonly culturas = signal<CulturaInfo[]>([]);
  readonly areas = signal<UnirvExperimentalArea[]>([]);
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);

  readonly culturaSelecionada = signal<CulturaInfo | null>(null);
  readonly pragaSelecionada = signal<PragaInfo | null>(null);

  readonly totalPragas = computed(() => this.culturas().reduce((s, c) => s + c.pragas.length, 0));

  async carregarCatalogos(): Promise<void> {
    if (this.culturas().length && this.areas().length) return;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const [culturas, areas] = await Promise.all([
        firstValueFrom(this.http.get<CulturaInfo[]>(`${API_URL}/catalogo/culturas`)),
        firstValueFrom(this.http.get<UnirvExperimentalArea[]>(`${API_URL}/catalogo/areas-unirv`)),
      ]);
      this.culturas.set(culturas);
      this.areas.set(areas);
    } catch {
      this.erro.set('Não foi possível carregar os catálogos. Verifique se o backend está rodando em http://localhost:3000.');
    } finally {
      this.carregando.set(false);
    }
  }

  areaPorId(id: string | null | undefined): UnirvExperimentalArea | undefined {
    return this.areas().find((a) => a.id === id);
  }

  selecionarCultura(c: CulturaInfo | null): void {
    this.culturaSelecionada.set(c);
    this.pragaSelecionada.set(null);
  }

  selecionarPraga(p: PragaInfo | null): void {
    this.pragaSelecionada.set(p);
  }
}
