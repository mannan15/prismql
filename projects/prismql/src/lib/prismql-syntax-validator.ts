import { OPERATORS_BY_TYPE, PrismQlFieldConfig, PrismQlSyntaxResult, PrismQlToken, PrismQlValidationError, describeRegex, isFieldMandatory, isValidIsoDate, resolveTodayOffset } from './prismql.models';

export class PrismQlSyntaxValidator {
  private pos = 0;
  private errors: PrismQlValidationError[] = [];
  private replacements: Array<{ start: number; end: number; text: string }> = [];
  private usedFieldIds = new Set<string>();
  private fieldMap = new Map<string, PrismQlFieldConfig>();

  constructor(private fields: PrismQlFieldConfig[]) {
    for (const f of fields) {
      this.fieldMap.set(f.displayName.trim().toLowerCase(), f);
      this.fieldMap.set(f.columnId.trim().toLowerCase(), f);
      if (f.entityName) {
        this.fieldMap.set(`${f.entityName.trim()}.${f.columnId.trim()}`.toLowerCase(), f);
      }
    }
  }

  validate(input: string, tokens: PrismQlToken[]): PrismQlSyntaxResult {
    this.pos = 0;
    this.errors = [];
    this.replacements = [];
    this.usedFieldIds.clear();

    if (input.trim()) {
      for (const t of tokens) {
        if (t.unclosed) this.addError('Unclosed string literal.', t.start, t.end);
      }
      this.parseOrExpr(tokens);
      if (this.matchKeyword(tokens, 'ORDER')) this.parseOrderBy(tokens);
      if (this.pos < tokens.length) {
        const extra = tokens[this.pos];
        this.addError(`Unexpected token "${extra.raw}". Expected AND, OR, or ORDER BY.`, extra.start, extra.end);
      }
    }

    for (const field of this.fields) {
      if (isFieldMandatory(field) && !this.usedFieldIds.has(field.columnId)) {
        this.addError(`Mandatory field "${field.displayName}" is required and cannot be removed.`, 0, 0);
      }
    }

    const sortedReplacements = [...this.replacements].sort((a, b) => b.start - a.start);
    let mappedQuery = input;
    for (const r of sortedReplacements) {
      mappedQuery = mappedQuery.slice(0, r.start) + r.text + mappedQuery.slice(r.end);
    }
    return { isValid: this.errors.length === 0, errors: this.errors, mappedQuery };
  }

  private parseOrExpr(tokens: PrismQlToken[]): void {
    this.parseAndExpr(tokens);
    while (this.matchKeyword(tokens, 'OR')) {
      if (this.isAtEnd(tokens)) {
        const prev = tokens[this.pos - 1];
        this.addError('Expected a clause after "OR".', prev.start, prev.end);
        return;
      }
      this.parseAndExpr(tokens);
    }
  }

  private parseAndExpr(tokens: PrismQlToken[]): void {
    this.parsePrimary(tokens);
    while (this.matchKeyword(tokens, 'AND')) {
      if (this.isAtEnd(tokens)) {
        const prev = tokens[this.pos - 1];
        this.addError('Expected a clause after "AND".', prev.start, prev.end);
        return;
      }
      this.parsePrimary(tokens);
    }
  }

  private parsePrimary(tokens: PrismQlToken[]): void {
    const token = tokens[this.pos];
    if (!token) {
      const end = tokens.length ? tokens[tokens.length - 1].end : 0;
      this.addError('Expected a field name or "(".', end, end);
      return;
    }
    if (token.type === 'LPAREN') {
      const openParen = tokens[this.pos++];
      if (tokens[this.pos]?.type === 'RPAREN') {
        const closeParen = tokens[this.pos++];
        this.addError('Empty parentheses "()" are not allowed.', openParen.start, closeParen.end);
        return;
      }
      this.parseOrExpr(tokens);
      if (tokens[this.pos]?.type === 'RPAREN') this.pos++;
      else this.addError('Missing closing parenthesis ")".', openParen.start, openParen.end);
      return;
    }
    this.parseClause(tokens);
  }

  private parseClause(tokens: PrismQlToken[]): void {
    const fieldToken = tokens[this.pos];
    if (!fieldToken || (fieldToken.type !== 'WORD' && fieldToken.type !== 'QUOTED')) {
      this.addError(`Expected a field name, got "${fieldToken?.raw ?? 'end of query'}".`, fieldToken?.start ?? 0, fieldToken?.end ?? 0);
      this.pos++;
      return;
    }
    this.pos++;
    const field = this.fieldMap.get(fieldToken.value.trim().toLowerCase());
    if (!field) {
      this.addError(`Unknown field "${fieldToken.value}".`, fieldToken.start, fieldToken.end);
    } else {
      this.usedFieldIds.add(field.columnId);
      this.replacements.push({ start: fieldToken.start, end: fieldToken.end, text: this.formatMappedField(field) });
    }
    const opToken = tokens[this.pos];
    if (!opToken) {
      this.addError(`Expected an operator after "${fieldToken.raw}".`, fieldToken.end, fieldToken.end);
      return;
    }
    const op = opToken.value.toUpperCase();
    const allowedOps = field ? OPERATORS_BY_TYPE[field.type] : [];
    if (opToken.type !== 'OPERATOR') {
      this.addError(`Expected an operator, got "${opToken.raw}".`, opToken.start, opToken.end);
      return;
    }
    if (field && !allowedOps.includes(op)) {
      this.addError(`Operator "${op}" is not valid for ${field.type} field "${field.displayName}". Allowed: ${allowedOps.join(', ')}.`, opToken.start, opToken.end);
    }
    this.pos++;
    if (op === 'IN' || op === 'NOT IN') this.parseInList(tokens, field, opToken);
    else if (op === 'BETWEEN') this.parseBetweenValue(tokens, field, opToken);
    else if (field?.type === 'date') this.parseDateExpression(tokens, field, opToken);
    else this.parseSingleValue(tokens, field, opToken);
  }

  private parseBetweenValue(tokens: PrismQlToken[], field: PrismQlFieldConfig | undefined, opToken: PrismQlToken): void {
    const startRes = this.parseDateExpression(tokens, field, opToken);
    if (!this.matchKeyword(tokens, 'AND')) {
      const next = tokens[this.pos];
      this.addError('Expected "AND" between start and end dates in BETWEEN range.', next?.start ?? opToken.end, next?.end ?? opToken.end);
      return;
    }
    const andToken = tokens[this.pos - 1];
    const endRes = this.parseDateExpression(tokens, field, andToken);
    if (startRes?.resolved && endRes?.resolved && startRes.resolved > endRes.resolved) {
      this.addError(`Range start date (${startRes.resolved}) cannot be after end date (${endRes.resolved}).`, startRes.start, endRes.end);
    }
  }

  private parseDateExpression(tokens: PrismQlToken[], field: PrismQlFieldConfig | undefined, prevToken: PrismQlToken): { resolved: string | null; start: number; end: number } | null {
    const tok = tokens[this.pos];
    if (!tok) {
      this.addError(`Expected a date or TODAY expression after "${prevToken.raw}".`, prevToken.end, prevToken.end);
      return null;
    }
    if (tok.type === 'LPAREN') {
      const openParen = tokens[this.pos++];
      const core = this.parseTodayCore(tokens, openParen);
      if (!core) return null;
      const closeParen = tokens[this.pos];
      if (!closeParen || closeParen.type !== 'RPAREN') {
        this.addError('Expected closing ")" after TODAY expression.', closeParen?.start ?? core.end, closeParen?.end ?? core.end);
        return { resolved: core.resolved, start: openParen.start, end: core.end };
      }
      this.pos++;
      if (core.resolved) this.replacements.push({ start: openParen.start, end: closeParen.end, text: `"${core.resolved}"` });
      return { resolved: core.resolved, start: openParen.start, end: closeParen.end };
    }
    if (tok.type === 'WORD' && /^TODAY([+-].*)?$/i.test(tok.value)) {
      const core = this.parseTodayCore(tokens, prevToken);
      if (core?.resolved) this.replacements.push({ start: core.start, end: core.end, text: `"${core.resolved}"` });
      return core;
    }
    if (tok.type === 'WORD' || tok.type === 'QUOTED') {
      this.pos++;
      if (!isValidIsoDate(tok.value)) {
        this.addError(`"${tok.value}" must be a valid date (YYYY-MM-DD) or TODAY expression${field ? ` for "${field.displayName}"` : ''}.`, tok.start, tok.end);
        return { resolved: null, start: tok.start, end: tok.end };
      }
      return { resolved: tok.value, start: tok.start, end: tok.end };
    }
    this.addError(`Expected a date or TODAY expression, got "${tok.raw}".`, tok.start, tok.end);
    this.pos++;
    return null;
  }

  private parseTodayCore(tokens: PrismQlToken[], prevToken: PrismQlToken): { resolved: string | null; start: number; end: number } | null {
    const todayTok = tokens[this.pos];
    if (!todayTok || todayTok.type !== 'WORD') {
      this.addError(`Expected "TODAY", got "${todayTok?.raw ?? 'end of query'}".`, todayTok?.start ?? prevToken.end, todayTok?.end ?? prevToken.end);
      return null;
    }
    const val = todayTok.value;
    const upper = val.toUpperCase();
    const compactMatch = /^TODAY([+-])(\d+)$/i.exec(val);
    if (compactMatch) {
      this.pos++;
      const sign = compactMatch[1] === '-' ? -1 : 1;
      return { resolved: resolveTodayOffset(sign * Number(compactMatch[2])), start: todayTok.start, end: todayTok.end };
    }
    const trailingOpMatch = /^TODAY([+-])$/i.exec(val);
    if (trailingOpMatch) {
      this.pos++;
      const sign = trailingOpMatch[1] === '-' ? -1 : 1;
      const numTok = tokens[this.pos];
      if (!numTok || numTok.type !== 'WORD' || !/^\d+$/.test(numTok.value)) {
        this.addError(`Expected a whole number of days after "${todayTok.raw}".`, numTok?.start ?? todayTok.end, numTok?.end ?? todayTok.end);
        return { resolved: null, start: todayTok.start, end: numTok?.end ?? todayTok.end };
      }
      this.pos++;
      return { resolved: resolveTodayOffset(sign * Number(numTok.value)), start: todayTok.start, end: numTok.end };
    }
    if (upper !== 'TODAY') {
      this.addError(`Invalid TODAY expression "${todayTok.raw}".`, todayTok.start, todayTok.end);
      this.pos++;
      return { resolved: null, start: todayTok.start, end: todayTok.end };
    }
    this.pos++;
    const next = tokens[this.pos];
    if (next?.type === 'WORD' && /^([+-])(\d+)$/.test(next.value)) {
      this.pos++;
      const sign = next.value[0] === '-' ? -1 : 1;
      return { resolved: resolveTodayOffset(sign * Number(next.value.slice(1))), start: todayTok.start, end: next.end };
    }
    if (next?.type === 'WORD' && (next.value === '+' || next.value === '-')) {
      const sign = next.value === '-' ? -1 : 1;
      this.pos++;
      const numTok = tokens[this.pos];
      if (!numTok || numTok.type !== 'WORD' || !/^\d+$/.test(numTok.value)) {
        this.addError(`Expected a whole number of days after "${next.value}".`, numTok?.start ?? next.end, numTok?.end ?? next.end);
        return { resolved: null, start: todayTok.start, end: numTok?.end ?? next.end };
      }
      this.pos++;
      return { resolved: resolveTodayOffset(sign * Number(numTok.value)), start: todayTok.start, end: numTok.end };
    }
    return { resolved: resolveTodayOffset(0), start: todayTok.start, end: todayTok.end };
  }

  private parseSingleValue(tokens: PrismQlToken[], field: PrismQlFieldConfig | undefined, prevToken: PrismQlToken): void {
    const valToken = tokens[this.pos];
    if (!valToken) {
      this.addError(`Expected a value after "${prevToken.raw}".`, prevToken.end, prevToken.end);
      return;
    }
    if (valToken.type !== 'WORD' && valToken.type !== 'QUOTED') {
      this.addError(`Expected a value, got "${valToken.raw}".`, valToken.start, valToken.end);
      return;
    }
    this.pos++;
    if (field) this.validateValue(field, valToken);
  }

  private parseInList(tokens: PrismQlToken[], field: PrismQlFieldConfig | undefined, opToken: PrismQlToken): void {
    const open = tokens[this.pos];
    if (!open || open.type !== 'LPAREN') {
      this.addError(`Expected "(" after "${opToken.raw}".`, open?.start ?? opToken.end, open?.end ?? opToken.end);
      return;
    }
    this.pos++;
    if (tokens[this.pos]?.type === 'RPAREN') {
      const close = tokens[this.pos++];
      this.addError(`"${opToken.raw} ()" list cannot be empty.`, open.start, close.end);
      return;
    }
    while (!this.isAtEnd(tokens)) {
      const valToken = tokens[this.pos];
      if (valToken.type !== 'WORD' && valToken.type !== 'QUOTED') {
        this.addError(`Expected a value in list, got "${valToken.raw}".`, valToken.start, valToken.end);
        return;
      }
      this.pos++;
      if (field) this.validateValue(field, valToken);
      const next = tokens[this.pos];
      if (next?.type === 'COMMA') {
        this.pos++;
        if (tokens[this.pos]?.type === 'RPAREN') {
          this.addError('Trailing comma before ")" is not allowed.', next.start, next.end);
          this.pos++;
          return;
        }
        continue;
      }
      if (next?.type === 'RPAREN') { this.pos++; return; }
      this.addError(`Expected "," or ")" in list, got "${next?.raw ?? 'end of query'}".`, next?.start ?? valToken.end, next?.end ?? valToken.end);
      return;
    }
    this.addError('Unclosed "(" in IN list.', open.start, open.end);
  }

  private parseOrderBy(tokens: PrismQlToken[]): void {
    if (!this.matchKeyword(tokens, 'BY')) {
      const prev = tokens[this.pos - 1];
      this.addError('Expected "BY" after "ORDER".', prev.start, prev.end);
      return;
    }
    if (this.isAtEnd(tokens)) {
      const prev = tokens[this.pos - 1];
      this.addError('Expected a field name after "ORDER BY".', prev.end, prev.end);
      return;
    }
    while (!this.isAtEnd(tokens)) {
      const fieldToken = tokens[this.pos];
      if (!fieldToken || (fieldToken.type !== 'WORD' && fieldToken.type !== 'QUOTED')) {
        this.addError('Expected a field name in ORDER BY.', fieldToken?.start ?? 0, fieldToken?.end ?? 0);
        return;
      }
      this.pos++;
      const field = this.fieldMap.get(fieldToken.value.trim().toLowerCase());
      if (!field) this.addError(`Unknown field "${fieldToken.value}" in ORDER BY.`, fieldToken.start, fieldToken.end);
      else this.replacements.push({ start: fieldToken.start, end: fieldToken.end, text: this.formatMappedField(field) });
      const dir = tokens[this.pos];
      if (dir?.type === 'WORD' && ['ASC', 'DESC'].includes(dir.value.toUpperCase())) this.pos++;
      if (tokens[this.pos]?.type === 'COMMA') { this.pos++; continue; }
      break;
    }
  }

  private validateValue(field: PrismQlFieldConfig, token: PrismQlToken): void {
    const val = token.value;
    if (field.type === 'number' && !/^-?\d+(\.\d+)?$/.test(val)) {
      this.addError(`"${val}" is not a valid number for "${field.displayName}".`, token.start, token.end);
    } else if (field.type === 'string' && field.regex) {
      try {
        if (!new RegExp(field.regex).test(val)) {
          const msg = field.regexErrorMessage || `"${val}" is invalid for "${field.displayName}". Expected: ${describeRegex(field.regex)}.`;
          this.addError(msg, token.start, token.end);
        }
      } catch {
        this.addError(`Invalid regex configured for "${field.displayName}".`, token.start, token.end);
      }
    }
  }

  private matchKeyword(tokens: PrismQlToken[], keyword: string): boolean {
    const t = tokens[this.pos];
    if (t?.type === 'WORD' && t.value.toUpperCase() === keyword) { this.pos++; return true; }
    return false;
  }

  private isAtEnd(tokens: PrismQlToken[]): boolean { return this.pos >= tokens.length; }
  private addError(message: string, start: number, end: number): void { this.errors.push({ message, start, end }); }
  private formatMappedField(field: PrismQlFieldConfig): string { return field.entityName ? `${field.entityName}.${field.columnId}` : field.columnId; }
}