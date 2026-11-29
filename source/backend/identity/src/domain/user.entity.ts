import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Role } from '../common/auth/user-context';
import { UserStatus } from './enums/user-status.enum';

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 255 }) email: string;
  @Column({ name: 'password_hash', type: 'varchar', length: 60 }) passwordHash: string;
  @Column({ name: 'full_name', type: 'varchar', length: 100 }) fullName: string;
  @Column({ type: 'varchar', length: 10 }) phone: string;
  @Column({ type: 'enum', enum: Object.values(Role), enumName: 'user_role', default: Role.CUSTOMER }) role: Role;
  @Column({ type: 'enum', enum: Object.values(UserStatus), enumName: 'user_status', default: UserStatus.ACTIVE }) status: UserStatus;
  @Column({ name: 'pwd_change_failures', type: 'smallint', default: 0 }) pwdChangeFailures: number;
  @Column({ name: 'pwd_change_first_failed_at', type: 'timestamptz', nullable: true }) pwdChangeFirstFailedAt: Date | null;
  @Column({ name: 'pwd_change_locked_until', type: 'timestamptz', nullable: true }) pwdChangeLockedUntil: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}
