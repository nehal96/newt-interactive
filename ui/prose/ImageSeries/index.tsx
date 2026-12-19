import Image from "next/image";
import { useState } from "react";
import { Button } from "@ui/controls";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";

interface ImageSeriesProps {
  images: {
    src: string;
    alt: string;
    width: number;
    height: number;
    caption?: React.ReactNode;
  }[];
  maxWidth?: string;
}

const ImageSeries: React.FC<ImageSeriesProps> = ({
  images,
  maxWidth = "550px",
}) => {
  const [currentImage, setCurrentImage] = useState(0);

  const handlePrev = () => {
    setCurrentImage((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentImage((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="flex flex-col items-center max-w-prose mx-auto">
      <div className="w-full mx-auto">
        <Image
          src={images[currentImage].src}
          alt={images[currentImage].alt}
          width={images[currentImage].width || 500}
          height={images[currentImage].height || 500}
          sizes={`(min-width: ${maxWidth}) ${maxWidth}, 100vw`}
          style={{
            width: "100%",
            height: "auto",
            margin: "0 auto",
            maxWidth,
          }}
        />
      </div>
      {images[currentImage].caption && (
        <div className="max-w-[550px] w-full mx-auto text-center my-2 text-xs text-gray-500">
          {images[currentImage].caption}
        </div>
      )}
      {images.length > 1 && (
        <>
          <div className="flex justify-center mt-2 mb-2 md:mt-4">
            {images.map((_, index) => (
              <div
                key={index}
                className={`w-2 h-2 mx-1 rounded-full ${
                  index === currentImage ? "bg-black" : "bg-gray-300"
                }`}
              />
            ))}
          </div>
          <div className="flex justify-center w-full max-w-[550px] mt-2">
            <Button
              variant="secondary"
              onClick={handlePrev}
              aria-label="Previous image"
              className="mr-4"
              disabled={currentImage === 0}
            >
              <FiArrowLeft size={18} className="my-1" />
            </Button>
            <Button
              variant="secondary"
              onClick={handleNext}
              aria-label="Next image"
              disabled={currentImage === images.length - 1}
            >
              <FiArrowRight size={18} className="my-1" />
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default ImageSeries;
