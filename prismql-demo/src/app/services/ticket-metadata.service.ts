import { Injectable } from '@angular/core';
import { PrismQlFieldConfig, PrismQlFieldService, PrismQlSuggestionLoadContext } from '@prismql/angular';

@Injectable({ providedIn: 'root' })
export class TicketMetadataService implements PrismQlFieldService {
  async getFields(): Promise<PrismQlFieldConfig[]> {
    return [
      { entityName: 'ticket', columnId: 'tenant_id', displayName: 'Project', type: 'string', mandatory: true, defaultOperator: '=', defaultValue: 'CORE', suggestList: ['CORE', 'BILLING', 'INFRA'] },
      { entityName: 'ticket', columnId: 'status', displayName: 'Status', type: 'string' },
      { entityName: 'ticket', columnId: 'ticket_code', displayName: 'Ticket Code', type: 'string', regex: '^[A-Z]{2,5}-\\d+$' },
      { entityName: 'ticket', columnId: 'tag', displayName: 'Tag', type: 'string', regex: '^[A-Za-z0-9]{1,5}$' },
      { entityName: 'ticket', columnId: 'summary', displayName: 'Summary', type: 'string' },
      { entityName: 'billing', columnId: 'amount', displayName: 'Amount', type: 'number' },
      { entityName: 'ticket', columnId: 'created_date', displayName: 'Created Date', type: 'date' }
    ];
  }
  async getStatusSuggestions(ctx: PrismQlSuggestionLoadContext): Promise<string[]> { return ['Open', 'In Progress', 'Resolved', 'Closed'].filter(v => v.toLowerCase().includes(ctx.searchText.toLowerCase())); }
  async getTagSuggestions(ctx: PrismQlSuggestionLoadContext): Promise<string[]> { return ['AUTH', 'UI01', 'PERF', 'BUG9', 'TAX26', 'K8S'].filter(v => v.toLowerCase().includes(ctx.searchText.toLowerCase())); }
  async getTicketCodeSuggestions(ctx: PrismQlSuggestionLoadContext): Promise<string[]> { return ['CORE-101', 'CORE-104', 'CORE-109', 'CORE-112', 'BILL-201', 'INF-305'].filter(v => v.toLowerCase().includes(ctx.searchText.toLowerCase())); }
}