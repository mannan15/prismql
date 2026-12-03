import { Injectable } from '@angular/core';
import { PrismQlFieldConfig, PrismQlSuggestionContext, PrismQlSuggestionResult } from '@prismql/angular';

@Injectable({ providedIn: 'root' })
export class TicketMetadataService {
  async loadFieldMetadata(): Promise<PrismQlFieldConfig[]> {
    return [
      {
        entityName: 'ticket',
        columnId: 'tenant_id',
        displayName: 'Project',
        type: 'string',
        mandatory: true,
        defaultOperator: '=',
        defaultValue: 'CORE',
        suggestList: ['CORE', 'BILLING', 'INFRA']
      },
      {
        entityName: 'ticket',
        columnId: 'status',
        displayName: 'Status',
        type: 'string'
      },
      {
        entityName: 'ticket',
        columnId: 'ticket_code',
        displayName: 'Ticket Code',
        type: 'string',
        regex: '^[A-Z]{2,5}-\\d+$',
        regexErrorMessage: 'Must match format like CORE-101'
      },
      {
        entityName: 'ticket',
        columnId: 'tag',
        displayName: 'Tag',
        type: 'string',
        regex: '^[A-Za-z0-9]{1,5}$',
        regexErrorMessage: 'Tag must be 1-5 alphanumeric characters'
      },
      {
        entityName: 'ticket',
        columnId: 'summary',
        displayName: 'Summary',
        type: 'string'
      },
      {
        entityName: 'billing',
        columnId: 'amount',
        displayName: 'Amount',
        type: 'number'
      },
      {
        entityName: 'ticket',
        columnId: 'created_date',
        displayName: 'Created Date',
        type: 'date'
      }
    ];
  }

  async getStatusSuggestions(ctx: PrismQlSuggestionContext): Promise<PrismQlSuggestionResult> {
    const all = [
      { value: 'Open', detail: 'Active queue' },
      { value: 'In Progress', detail: 'Assigned' },
      { value: 'Resolved', detail: 'Awaiting verify' },
      { value: 'Closed', detail: 'Archived' }
    ];
    const q = ctx.searchText.toLowerCase();
    return all.filter(item => item.value.toLowerCase().includes(q));
  }

  async getTagSuggestions(ctx: PrismQlSuggestionContext): Promise<PrismQlSuggestionResult> {
    const tags = ['AUTH1', 'UI02', 'PERF', 'CSS', 'TAX', 'K8S'];
    const q = ctx.searchText.toLowerCase();
    return tags.filter(t => t.toLowerCase().includes(q));
  }
}
