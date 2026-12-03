import React, { useState } from 'react';

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
  onErrorCustom?: () => void;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  fallbackSrc,
  onErrorCustom,
  onError: onErrorProp,
  ...props
}) => {
  const [error, setError] = useState(false);

  const handleError = () => {
    setError(true);
    onErrorCustom?.();
    onErrorProp?.(new Event('error') as any);
  };

  if (error && fallbackSrc) {
    return <img {...props} src={fallbackSrc} onError={undefined} />;
  }

  return <img {...props} onError={handleError} />;
};
