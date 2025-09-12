// Authentication hook for video conferencing platform
import { useQuery } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";

export function useAuth() {
  const { data: user, isLoading, error } = useQuery({
    queryKey: ["/api/auth/user"],
    queryFn: getQueryFn({ on401: "returnNull" }),
    retry: false,
  });

  console.log('useAuth state:', { user, isLoading, error, isAuthenticated: !!user });

  return {
    user,
    isLoading,
    error,
    isAuthenticated: !!user,
  };
}