import { Column, Entity, PrimaryColumn } from 'typeorm';
import { AccountStatus } from './enums/account-status.enum';

@Entity('accounts')
export class Account {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'account_number', type: 'char', length: 10 }) accountNumber!: string;
  @Column({ name: 'owner_id', type: 'uuid' }) ownerId!: string;
  @Column({ name: 'owner_name', type: 'varchar', length: 100 }) ownerName!: string;
  @Column({ type: 'enum', enum: AccountStatus, enumName: 'account_status' }) status!: AccountStatus;
  @Column({ type: 'bigint' }) balance!: number;
  @Column({ name: 'available_balance', type: 'bigint' }) availableBalance!: number;
  @Column({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true }) closedAt!: Date | null;
}
