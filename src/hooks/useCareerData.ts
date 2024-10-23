import { useEffect, useState } from 'react';
import careerData from '../data/career-guidance-data.json';
import { toast } from "sonner";

const STORAGE_KEY = 'career-guidance-data';

export const useCareerData = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<typeof careerData | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        // Check if data exists in localStorage
        const storedData = localStorage.getItem(STORAGE_KEY);
        
        if (storedData) {
          setData(JSON.parse(storedData));
        } else {
          // If not in localStorage, use the imported data
          localStorage.setItem(STORAGE_KEY, JSON.stringify(careerData));
          setData(careerData);
        }
      } catch (error) {
        const err = error instanceof Error ? error : new Error('Unknown error occurred');
        setError(err);
        console.error('Error loading career data:', error);
        toast.error('Error loading career guidance data');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, []);

  return { data, isLoading, error };
};