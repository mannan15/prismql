import { Injectable } from '@angular/core';
import { PrismQlNewPresetInput, PrismQlPresetConfig, PrismQlPresetService } from '@prismql/angular';

@Injectable({ providedIn: 'root' })
export class PresetStorageService implements PrismQlPresetService {
  private readonly storageKey = 'prismql_demo_presets_v1';

  private readonly seedPresets: PrismQlPresetConfig[] = [
    {
      id: 'default-status',
      label: 'Default + Status',
      description: 'Active CORE tickets sorted by highest amount',
      query: 'Project = "CORE" AND Status IN ("Open", "In Progress") ORDER BY Amount DESC',
      isDefault: true,
      isShared: true
    },
    {
      id: 'last-7-days',
      label: 'Last 7 Days',
      description: 'Rolling 7-day window using TODAY',
      query: 'Project = "CORE" AND "Created Date" BETWEEN (TODAY - 7) AND TODAY ORDER BY "Created Date" DESC',
      isShared: true
    },
    {
      id: 'my-private',
      label: 'My High-Value View',
      description: 'Private personal filter over $1,000',
      query: 'Project = "CORE" AND Amount >= 1000',
      isShared: false,
      removable: true
    }
  ];

  async getPresets(): Promise<PrismQlPresetConfig[]> {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as PrismQlPresetConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage restrictions
    }
    return [...this.seedPresets];
  }

  async savePreset(input: PrismQlNewPresetInput): Promise<PrismQlPresetConfig[]> {
    const list = await this.getPresets();
    let updated: PrismQlPresetConfig[];
    if (input.id) {
      updated = list.map(p => {
        if (p.id === input.id) {
          return { ...p, label: input.label, description: input.description, isDefault: input.isDefault, isShared: input.isShared };
        }
        return input.isDefault ? { ...p, isDefault: false } : p;
      });
    } else {
      const base = input.isDefault ? list.map(p => ({ ...p, isDefault: false })) : list;
      updated = [
        ...base,
        {
          id: `preset-${Date.now()}`,
          label: input.label,
          description: input.description,
          query: input.query,
          removable: true,
          isDefault: input.isDefault,
          isShared: input.isShared
        }
      ];
    }
    this.persist(updated);
    return updated;
  }

  async deletePreset(id: string): Promise<void> {
    const list = await this.getPresets();
    this.persist(list.filter(p => p.id !== id));
  }

  async setDefaultPreset(id: string): Promise<void> {
    const list = await this.getPresets();
    this.persist(list.map(p => ({ ...p, isDefault: p.id === id })));
  }

  private persist(list: PrismQlPresetConfig[]): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(list));
    } catch {
      // Ignore storage restrictions
    }
  }
}
