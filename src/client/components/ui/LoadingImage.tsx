import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react'
import clsx from 'clsx'
import { Loader2 } from 'lucide-react'

interface LoadingImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  /** 外层容器类名，默认 absolute inset-0 铺满父级定位容器 */
  wrapperClassName?: string
  /** 加载中 spinner 的尺寸/颜色 */
  spinnerClassName?: string
  /** 加载完成后叠加到 <img> 上的透明度等类名（默认 opacity-100） */
  loadedClassName?: string
}

/** 带加载 spinner 与淡入过渡的图片：未加载完成时居中显示旋转图标 */
export function LoadingImage({
  wrapperClassName,
  spinnerClassName,
  className,
  loadedClassName,
  onLoad,
  onError,
  src,
  ...rest
}: LoadingImageProps) {
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    setLoaded(false)
    const img = imgRef.current
    if (img?.complete && img.naturalWidth > 0) setLoaded(true)
  }, [src])

  return (
    <div className={clsx('pointer-events-none relative', wrapperClassName ?? 'absolute inset-0')}>
      {!loaded && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Loader2 className={clsx('animate-spin text-pink-300', spinnerClassName ?? 'h-5 w-5')} />
        </span>
      )}
      <img
        ref={imgRef}
        src={src}
        draggable={false}
        {...rest}
        onLoad={(e) => {
          setLoaded(true)
          onLoad?.(e)
        }}
        onError={(e) => {
          // 失败时不再转圈，保留占位底色
          setLoaded(true)
          onError?.(e)
        }}
        className={clsx(
          'transition duration-300',
          loaded ? (loadedClassName ?? 'opacity-100') : 'opacity-0',
          className,
        )}
      />
    </div>
  )
}