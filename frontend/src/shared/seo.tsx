// SEO / Open Graph элементтері — қосылған код (өзгертілмеген)
// Her bette <head>-ге қосылady: <SEO title description ... />
import React from "react";

export type SEOProps = {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: "website" | "article";
  siteName?: string;
  lang?: string;
  noindex?: boolean;
  robots?: string;
};

export function SEO({
  title,
  description,
  image,
  url,
  type = "website",
  siteName = "SmartEye",
  lang = "kk",
  noindex = false,
  robots,
}: SEOProps) {
  const ogImage = image || "/icon.svg";
  const ogUrl = url || (typeof window !== "undefined" ? window.location.origin : "");
  const robotValue = noindex ? "noindex, nofollow" : (robots || "index, follow");
  return (
    <>
      <title>{title || "SmartEye — дүкен қауіпсіздігі мен жоғалған заттар"}</title>
      <meta name="description" content={description || "SmartEye — камера оқиғалары, табылған заттар тізілімі және клиент порталы бір жүйеде."} />
      <meta name="robots" content={robotValue} />
      <meta name="lang" content={lang} />
      {/* Open Graph */}
      <meta property="og:title" content={title || "SmartEye — дүкен қауіпсіздігі мен жоғалған заттар"} />
      <meta property="og:description" content={description || "SmartEye — камера оқиғалары, табылған заттар тізілімі және клиент порталы бір жүйеде."} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={ogUrl} />
      <meta property="og:site_name" content={siteName} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:locale" content={lang === "kk" ? "kk_KZ" : "ru_RU"} />
      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title || "SmartEye"} />
      <meta name="twitter:description" content={description || "SmartEye — дүкен қауіпсіздігі мен жоғалған заттар"} />
      <meta name="twitter:image" content={ogImage} />
    </>
  );
}
