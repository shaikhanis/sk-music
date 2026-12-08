const CC_BY_SA = { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' };

/** "From Wikipedia, text under CC BY-SA 4.0": required attribution for a reused summary. */
export function WikipediaSource({ info }) {
  if (!info?.pageUrl) return null;
  const license = info.textLicense && typeof info.textLicense === 'object' ? info.textLicense : CC_BY_SA;
  return (
    <p className="sk-subtle sk-artist-about__src">
      From{' '}
      <a className="sk-link" href={info.pageUrl} target="_blank" rel="noopener noreferrer">
        Wikipedia
      </a>
      , text under{' '}
      <a className="sk-link" href={license.url} target="_blank" rel="noopener noreferrer">
        {license.name}
      </a>
      .
    </p>
  );
}

/** Credit line for a Wikimedia Commons photo: author, licence and a link to the file page. */
export function PhotoCredit({ image }) {
  if (!image) return null;
  return (
    <p className="sk-photo-credit">
      Photo: {image.author || 'Unknown author'}
      {image.license && (
        <>
          {', '}
          {image.licenseUrl ? (
            <a className="sk-link" href={image.licenseUrl} target="_blank" rel="noopener noreferrer">
              {image.license}
            </a>
          ) : (
            image.license
          )}
        </>
      )}
      {image.filePage && (
        <>
          {' · '}
          <a className="sk-link" href={image.filePage} target="_blank" rel="noopener noreferrer">
            Wikimedia Commons
          </a>
        </>
      )}
    </p>
  );
}
