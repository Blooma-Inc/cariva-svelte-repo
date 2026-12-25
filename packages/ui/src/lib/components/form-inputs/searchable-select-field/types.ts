import type { Snippet } from 'svelte';

export interface SearchableSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SearchableSelectLabels {
  search: string;
  loading: string;
  searching: string;
  empty: string;
  noResults: string;
  retry: string;
  loadMore: string;
  loadingMore: string;
}

export interface SearchableSelectFieldProps {
  label: string;
  placeholder?: string;
  options?: SearchableSelectOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  selectedOption?: SearchableSelectOption | null;
  onSelectionChange?: (option: SearchableSelectOption) => void;
  search?: string;
  onSearchChange?: (search: string) => void;
  filterMode?: 'local' | 'remote';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  floatingLabel?: boolean;
  description?: string | Snippet;
  isLoading?: boolean;
  isSearching?: boolean;
  isLoadingMore?: boolean;
  error?: string;
  onRetry?: () => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  labels?: Partial<SearchableSelectLabels>;
  class?: string;
}
