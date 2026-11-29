import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { identityApi } from '../../api/identity/endpoints';
import { session } from '../../auth/session';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { TextField } from '../../shared/ui/TextField';
import { phoneSchema, type PhoneForm as PhoneFormValues } from './profile.schemas';

export function PhoneForm({ initial }: { initial: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<PhoneFormValues>({ resolver: zodResolver(phoneSchema), defaultValues: { phone: initial } });

  const update = useMutation({
    mutationFn: (v: PhoneFormValues) => identityApi.updatePhone(v.phone),
    onSuccess: (user) => {
      queryClient.setQueryData(['me'], user);
      session.setUser(user);
      reset({ phone: user.phone });
      toast.success('Đã cập nhật số điện thoại.');
    },
  });

  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold text-ink">Cập nhật số điện thoại</h2>
      <form onSubmit={handleSubmit((v) => update.mutate(v))} className="space-y-4" noValidate>
        {update.error && <Alert tone="error">{describeError(update.error)}</Alert>}
        <TextField label="Số điện thoại" type="tel" inputMode="numeric" error={errors.phone?.message} {...register('phone')} />
        <Button type="submit" loading={update.isPending} disabled={!isDirty}>
          Lưu thay đổi
        </Button>
      </form>
    </Card>
  );
}
