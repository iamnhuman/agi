export const dossierPanelCell={width:64,height:16,columns:5} as const;

export function DossierCasework(){
 return <span className="dossier-casework" aria-hidden="true">
  <i className="case-crown"/><i className="case-spine case-spine--left"/><i className="case-spine case-spine--right"/>
 </span>;
}
