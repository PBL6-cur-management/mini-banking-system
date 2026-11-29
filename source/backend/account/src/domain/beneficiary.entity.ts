import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('beneficiaries')
export class Beneficiary {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ name: 'account_number', type: 'char', length: 10 }) accountNumber!: string;
  @Column({ type: 'varchar', length: 50 }) nickname!: string;
  @Column({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
