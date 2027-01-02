import { useEffect, useRef } from 'react';
import { ErrorMessage, Field, Form, Formik } from 'formik';
import * as Yup from 'yup';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createNote, getErrorMessage } from '../../services/noteService';
import { noteTags, type NewNote } from '../../types/note';
import css from './NoteForm.module.css';
interface NoteFormProps {
  onCancel: () => void;
  onSuccess: () => void;
}
export const noteSchema = Yup.object({
  title: Yup.string()
    .trim()
    .required('Title is required')
    .min(3, 'Title must be at least 3 characters')
    .max(50, 'Title must be at most 50 characters'),
  content: Yup.string().max(500, 'Content must be at most 500 characters'),
  tag: Yup.string()
    .oneOf(noteTags, 'Choose a valid tag')
    .required('Tag is required'),
});
const initialValues: NewNote = { title: '', content: '', tag: 'Todo' };
export default function NoteForm({ onCancel, onSuccess }: NoteFormProps) {
  const queryClient = useQueryClient();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const creation = useMutation({
    mutationFn: createNote,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notes'] });
      if (mounted.current) onSuccess();
    },
  });
  return (
    <Formik
      initialValues={initialValues}
      validationSchema={noteSchema}
      onSubmit={async (values) => {
        try {
          await creation.mutateAsync({ ...values, title: values.title.trim() });
        } catch {
          /* The mutation error is rendered; preserve entered values for retry. */
        }
      }}
    >
      {({ isSubmitting, errors, touched }) => (
        <Form className={css.form}>
          <div className={css.formGroup}>
            <label htmlFor="title">Title</label>
            <Field
              className={css.input}
              id="title"
              name="title"
              type="text"
              disabled={isSubmitting}
              aria-invalid={Boolean(touched.title && errors.title)}
              aria-describedby="title-error"
            />
            <ErrorMessage
              name="title"
              component="span"
              className={css.error}
              id="title-error"
            />
          </div>
          <div className={css.formGroup}>
            <label htmlFor="content">Content</label>
            <Field
              className={css.textarea}
              as="textarea"
              id="content"
              name="content"
              rows={8}
              disabled={isSubmitting}
              aria-invalid={Boolean(touched.content && errors.content)}
              aria-describedby="content-error"
            />
            <ErrorMessage
              name="content"
              component="span"
              className={css.error}
              id="content-error"
            />
          </div>
          <div className={css.formGroup}>
            <label htmlFor="tag">Tag</label>
            <Field
              className={css.select}
              as="select"
              id="tag"
              name="tag"
              disabled={isSubmitting}
              aria-invalid={Boolean(touched.tag && errors.tag)}
              aria-describedby="tag-error"
            >
              {noteTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </Field>
            <ErrorMessage
              name="tag"
              component="span"
              className={css.error}
              id="tag-error"
            />
          </div>
          {creation.isError && (
            <p role="alert" className={css.error}>
              {getErrorMessage(creation.error)}
            </p>
          )}
          <div className={css.actions}>
            <button
              className={css.cancelButton}
              type="button"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              className={css.submitButton}
              type="submit"
              disabled={isSubmitting || creation.isPending}
            >
              {isSubmitting ? 'Creating…' : 'Create note'}
            </button>
          </div>
        </Form>
      )}
    </Formik>
  );
}
