import { useEffect } from 'preact/hooks';
import { initSmoothScroll } from '../lib/smoothScroll';

export default function SmoothScroll() {
  useEffect(() => {
    void initSmoothScroll();
  }, []);

  return null;
}
