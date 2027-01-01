import { Toast } from '@base-ui/react/toast';

/** Where messages go; the `Toaster` in the root layout shows them. */
export const toasts = Toast.createToastManager();

export const notify = (title: string) => toasts.add({ title, type: 'success' });

/** The same message twice is one message. */
export const notifyError = (description: string) =>
  toasts.add({
    id: description,
    title: "That didn't work",
    description,
    type: 'error',
    priority: 'high',
  });
