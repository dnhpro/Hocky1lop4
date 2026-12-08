export class InvalidJsonBody extends Error {
 constructor() {
  super('Nội dung JSON không hợp lệ.');
 }
}

export function readJsonBody(body) {
 if (typeof body !== 'string') return body;
 try {
  return JSON.parse(body);
 } catch {
  throw new InvalidJsonBody();
 }
}
