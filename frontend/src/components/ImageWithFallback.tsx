import React, { useEffect, useState } from 'react';
import { resolverUrlImagen } from '../utils/inmueble';

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
  onErrorCustom?: () => void;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  fallbackSrc,
  onErrorCustom,
  onError: onErrorProp,
  src,
  ...props
}) => {
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
  }, [src]);

  const handleError: React.ReactEventHandler<HTMLImageElement> = (event) => {
    setError(true);
    onErrorCustom?.();
    onErrorProp?.(event);
  };

  if (error && fallbackSrc) {
    return <img {...props} src={fallbackSrc} onError={undefined} />;
  }

  const srcResuelto = typeof src === 'string' ? resolverUrlImagen(src) : src;

  return <img {...props} src={srcResuelto} onError={handleError} />;
};
