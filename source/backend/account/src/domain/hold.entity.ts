import { Column, Entity, PrimaryColumn } from 'typeorm';
import { HoldStatus } from './enums/hold-status.enum';

@Entity('holds')
export class Hold {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'transaction_id', type: 'uuid' }) transactionId!: string;
  @Column({ name: 'account_id', type: 'uuid', nullable: true }) accountId!: string | null;
  @Column({ type: 'bigint' }) amount!: number;
  @Column({ type: 'enum', enum: HoldStatus, enumName: 'hold_status' }) status!: HoldStatus;
  @Column({ type: 'varchar', length: 140, nullable: true }) description!: string | null;
  @Column({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}
