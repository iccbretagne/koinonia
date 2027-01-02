export { financeDelegationModule } from "./manifest";
export { delegateUserIds, delegationOrigin, listSteeredChurches, type SteeredChurch } from "./services/rights";
export {
  acceptDelegation,
  createDelegationCode,
  createDirectDelegation,
  getChurchDelegations,
  listEligiblePeople,
  loadLiveDelegation,
  previewDelegation,
  revokeDelegation,
  updateDelegation,
  type DelegationView,
} from "./services/delegations";
