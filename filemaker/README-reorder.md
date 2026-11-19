# Contact row reordering — FileMaker side

The widget now lets a user drag contact rows by the grip in the first column.
On drop it renumbers the rows 1..n and sends one script call:

```json
{
  "mode": "reorder",
  "vendorId": "M5LI0A7WYFKQUA5WUB69GK",
  "order": [ { "id": "OLCQ...", "sort": 1 }, { "id": "32KT...", "sort": 2 } ]
}
```

Three changes are needed in Unity_PO.fmp12 before that order sticks.

## 1. Add the field

`VendorContact::SortOrder` — Number, plain vanilla, no auto-enter.

Existing contacts can keep it empty. The widget treats an empty SortOrder as
"unsorted" and leaves those rows in their current order, below any row that
does have a value. The first drag on a vendor numbers all of that vendor's
contacts, so no back-fill script is required.

## 2. Include it in the JSON

`VendorContact::asJSON` — add one line:

```filemaker
;["SortOrder";SortOrder;JSONString]
```

JSONString, not JSONNumber, and deliberately: JSONNumber turns an empty
SortOrder into a literal 0, which erases the difference between "never sorted"
and "sorted first". The widget coerces the string to a number itself.

Without this the widget cannot see the stored order and every reload falls
back to record-creation order.

## 3. Add the script branches

Script: **Manage: Vendor Contacts**

- `reorder-branches.xml` — two new `Else If` branches (`reorder` hands off to
  the server, `reorderServer` walks the array and writes SortOrder).
  Paste these just before the final `End If` of the `$mode` chain: click the
  last comment step inside the `$mode = "search"` branch, then paste — FileMaker
  inserts below the selection.

- `newserver-sort.xml` — two steps for the existing `newServer` branch, so a
  contact created from the `+` button gets its sort value straight away.
  Paste after `Set Field [ VendorContact::jsID; $id ]` and before the
  `Commit Records/Requests` in that branch.

Both snippets reuse the field and layout IDs already in the file
(`VendorContact::_ID` id 1, `jsID` id 40, layout `VendorContact` id 24), so
nothing should paste in as `<Field Missing>`. If anything does, say which step
and it can be re-pulled from the DDR.

## Optional: portals

`List ( Vendor.VendorContact::asJSON )` returns records in the relationship's
sort order, which is currently unsorted. The widget sorts client-side, so it
does not depend on this — but if any layout shows these contacts in a portal
and you want it to agree with the widget, set the relationship
`Vendor → Vendor.VendorContact` to sort by `SortOrder` ascending.
