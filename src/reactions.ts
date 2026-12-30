export const reactions={shock:'震惊',angry:'愤怒',fire:'发火',flowers:'鲜花',laugh:'大笑',cool:'得意',cry:'流泪',love:'比心'}
export type ReactionKind=keyof typeof reactions
export const reactionKinds=Object.keys(reactions) as ReactionKind[]
export const reactionDuration=3200
export type Reaction={kind:ReactionKind;id:number;remaining:number}
