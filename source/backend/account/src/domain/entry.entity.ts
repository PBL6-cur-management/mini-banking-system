import { Column, Entity, PrimaryColumn } from 'typeorm';
import { EntryType } from './enums/entry-type.enum';

@Entity('entries')
export class Entry {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ type: 'enum', enum: EntryType, enumName: 'entry_type' }) type!: EntryType;
  @Column({ type: 'bigint' }) amount!: number;
  @Column({ name: 'balance_after', type: 'bigint' }) balanceAfter!: number;
  @Column({ name: 'reference_id', type: 'uuid' }) referenceId!: string;
  @Column({ type: 'varchar', length: 140, nullable: true }) description!: string | null;
  @Column({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
