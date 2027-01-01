import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  getAuthUser,
  signIn,
  signOut,
  signUp,
  updateProfile,
  uploadUserAvatar,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
} from '@/services/auth';
import { stopAllRuns } from '@/lib/assistant-runs';
import { QueryKey } from '@/types/query-key.enum';
import type { User } from '@/types';

export const useUser = (options?: { initialData?: User }) => {
  return useQuery({
    queryKey: [QueryKey.AUTH_USER],
    queryFn: getAuthUser,
    initialData: options?.initialData,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
};

export const useSignIn = (redirectTo = '/dashboard') => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: signIn,
    onSuccess: (data) => {
      queryClient.setQueryData([QueryKey.AUTH_USER], data.user);
      router.push(redirectTo);
    },
  });
};

export const useSignUp = (redirectTo = '/dashboard') => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: signUp,
    onSuccess: (data) => {
      queryClient.setQueryData([QueryKey.AUTH_USER], data.user);
      router.push(redirectTo);
    },
  });
};

export const useVerifyEmail = () => {
  return useMutation({
    mutationFn: verifyEmail,
  });
};

export const useResendVerification = () => {
  return useMutation({
    mutationFn: resendVerification,
  });
};

export const useForgotPassword = () => {
  return useMutation({
    mutationFn: forgotPassword,
  });
};

export const useResetPassword = () => {
  return useMutation({
    mutationFn: ({ token, newPassword }: { token: string; newPassword: string }) =>
      resetPassword(token, newPassword),
  });
};

export const useUpdateProfile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateProfile,
    onSuccess: (updated) => {
      queryClient.setQueryData([QueryKey.AUTH_USER], updated);
    },
  });
};

export const useUploadAvatar = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: uploadUserAvatar,
    onSuccess: (updated) => {
      queryClient.setQueryData([QueryKey.AUTH_USER], updated);
    },
  });
};

export const useSignOut = () => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: signOut,
    onSettled: () => {
      stopAllRuns();
      queryClient.clear();
      router.replace('/auth/login');
    },
  });
};
