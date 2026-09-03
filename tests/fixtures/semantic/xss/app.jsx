import React from 'react';
export function Profile({ userInput }) {
  const [html, setHtml] = React.useState('');
  React.useEffect(() => { setHtml(userInput); }, [userInput]);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
