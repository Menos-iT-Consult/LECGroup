import crypto from 'node:crypto';

const connectorWords = new Set(['A','AN','AND','AS','AT','BUT','BY','FOR','FROM','IN','INTO','NOR','OF','ON','OR','THE','TO','WITH']);

function programInitials(programName: string): string {
  const words = programName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().match(/[A-Z0-9]+/g) || [];
  const initials = words.filter(word => !connectorWords.has(word)).map(word => word.charAt(0)).join('');
  return initials || words.map(word => word.charAt(0)).join('') || 'PRG';
}

export function createTicketCode(programName: string, registrationYear = new Date().getUTCFullYear()): string {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const suffix = Array.from({ length: 5 }, () => alphabet.charAt(crypto.randomInt(alphabet.length)));
  if (!suffix.some(character => /[0-9]/.test(character))) {
    suffix[crypto.randomInt(suffix.length)] = '0123456789'.charAt(crypto.randomInt(10));
  }
  if (!suffix.some(character => /[A-Z]/.test(character))) {
    suffix[crypto.randomInt(suffix.length)] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.charAt(crypto.randomInt(26));
  }
  return `${programInitials(programName)}-${registrationYear}-${suffix.join('')}`;
}
