export interface IntakeAttachment {
  name: string;
  content: Buffer;
}

export interface IntakeMessage {
  uid: number;
  uidValidity: string;
  messageId: string;
  sender: string;
  subject: string;
  receivedAt: Date;
  body: string;
  attachments: IntakeAttachment[];
}

export interface IntakeBatch {
  uidValidity: string;
  messages: AsyncIterable<IntakeMessage>;
}

export interface IntakeMailbox {
  namespace: string;
  withBatch<T>(cursor: { uidValidity: string; uid: number } | null, since: Date, allowedSenders: ReadonlySet<string>, read: (batch: IntakeBatch) => Promise<T>): Promise<T>;
}
