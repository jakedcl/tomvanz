import {redirect} from 'next/navigation'

/** Short link from the map ⋯ menu; Studio handles auth. */
export default function AdminRedirect() {
  redirect('/studio')
}