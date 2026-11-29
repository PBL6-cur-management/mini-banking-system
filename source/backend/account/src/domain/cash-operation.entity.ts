import { Column, Entity, PrimaryColumn } from 'typeorm';
import { CashOperationType } from './enums/cash-operation-type.enum';

@Entity('cash_operations')
export class CashOperation {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'staff_id', type: 'uuid' }) staffId!: string;
  @Column({ name: 'idempotency_key', type: 'varchar', length: 64 }) idempotencyKey!: string;
  @Column({ name: 'request_hash', type: 'char', length: 64 }) requestHash!: string;
  @Column({ type: 'enum', enum: CashOperationType, enumName: 'cash_operation_type' }) type!: CashOperationType;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ type: 'bigint' }) amount!: number;
  @Column({ type: 'varchar', length: 140, nullable: true }) note!: string | null;
  @Column({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
