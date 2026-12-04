// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'whitelist_entry.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$WhitelistEntry {

 String get value; WhitelistEntryType get type; DateTime get createdAt; String? get reason; DateTime? get expiresAt;
/// Create a copy of WhitelistEntry
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$WhitelistEntryCopyWith<WhitelistEntry> get copyWith => _$WhitelistEntryCopyWithImpl<WhitelistEntry>(this as WhitelistEntry, _$identity);

  /// Serializes this WhitelistEntry to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is WhitelistEntry&&(identical(other.value, value) || other.value == value)&&(identical(other.type, type) || other.type == type)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt)&&(identical(other.reason, reason) || other.reason == reason)&&(identical(other.expiresAt, expiresAt) || other.expiresAt == expiresAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,value,type,createdAt,reason,expiresAt);

@override
String toString() {
  return 'WhitelistEntry(value: $value, type: $type, createdAt: $createdAt, reason: $reason, expiresAt: $expiresAt)';
}


}

/// @nodoc
abstract mixin class $WhitelistEntryCopyWith<$Res>  {
  factory $WhitelistEntryCopyWith(WhitelistEntry value, $Res Function(WhitelistEntry) _then) = _$WhitelistEntryCopyWithImpl;
@useResult
$Res call({
 String value, WhitelistEntryType type, DateTime createdAt, String? reason, DateTime? expiresAt
});




}
/// @nodoc
class _$WhitelistEntryCopyWithImpl<$Res>
    implements $WhitelistEntryCopyWith<$Res> {
  _$WhitelistEntryCopyWithImpl(this._self, this._then);

  final WhitelistEntry _self;
  final $Res Function(WhitelistEntry) _then;

/// Create a copy of WhitelistEntry
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? value = null,Object? type = null,Object? createdAt = null,Object? reason = freezed,Object? expiresAt = freezed,}) {
  return _then(_self.copyWith(
value: null == value ? _self.value : value // ignore: cast_nullable_to_non_nullable
as String,type: null == type ? _self.type : type // ignore: cast_nullable_to_non_nullable
as WhitelistEntryType,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as DateTime,reason: freezed == reason ? _self.reason : reason // ignore: cast_nullable_to_non_nullable
as String?,expiresAt: freezed == expiresAt ? _self.expiresAt : expiresAt // ignore: cast_nullable_to_non_nullable
as DateTime?,
  ));
}

}


/// Adds pattern-matching-related methods to [WhitelistEntry].
extension WhitelistEntryPatterns on WhitelistEntry {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _WhitelistEntry value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _WhitelistEntry() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _WhitelistEntry value)  $default,){
final _that = this;
switch (_that) {
case _WhitelistEntry():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _WhitelistEntry value)?  $default,){
final _that = this;
switch (_that) {
case _WhitelistEntry() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String value,  WhitelistEntryType type,  DateTime createdAt,  String? reason,  DateTime? expiresAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _WhitelistEntry() when $default != null:
return $default(_that.value,_that.type,_that.createdAt,_that.reason,_that.expiresAt);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String value,  WhitelistEntryType type,  DateTime createdAt,  String? reason,  DateTime? expiresAt)  $default,) {final _that = this;
switch (_that) {
case _WhitelistEntry():
return $default(_that.value,_that.type,_that.createdAt,_that.reason,_that.expiresAt);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String value,  WhitelistEntryType type,  DateTime createdAt,  String? reason,  DateTime? expiresAt)?  $default,) {final _that = this;
switch (_that) {
case _WhitelistEntry() when $default != null:
return $default(_that.value,_that.type,_that.createdAt,_that.reason,_that.expiresAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _WhitelistEntry extends WhitelistEntry {
  const _WhitelistEntry({required this.value, required this.type, required this.createdAt, this.reason, this.expiresAt}): super._();
  factory _WhitelistEntry.fromJson(Map<String, dynamic> json) => _$WhitelistEntryFromJson(json);

@override final  String value;
@override final  WhitelistEntryType type;
@override final  DateTime createdAt;
@override final  String? reason;
@override final  DateTime? expiresAt;

/// Create a copy of WhitelistEntry
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$WhitelistEntryCopyWith<_WhitelistEntry> get copyWith => __$WhitelistEntryCopyWithImpl<_WhitelistEntry>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$WhitelistEntryToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _WhitelistEntry&&(identical(other.value, value) || other.value == value)&&(identical(other.type, type) || other.type == type)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt)&&(identical(other.reason, reason) || other.reason == reason)&&(identical(other.expiresAt, expiresAt) || other.expiresAt == expiresAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,value,type,createdAt,reason,expiresAt);

@override
String toString() {
  return 'WhitelistEntry(value: $value, type: $type, createdAt: $createdAt, reason: $reason, expiresAt: $expiresAt)';
}


}

/// @nodoc
abstract mixin class _$WhitelistEntryCopyWith<$Res> implements $WhitelistEntryCopyWith<$Res> {
  factory _$WhitelistEntryCopyWith(_WhitelistEntry value, $Res Function(_WhitelistEntry) _then) = __$WhitelistEntryCopyWithImpl;
@override @useResult
$Res call({
 String value, WhitelistEntryType type, DateTime createdAt, String? reason, DateTime? expiresAt
});




}
/// @nodoc
class __$WhitelistEntryCopyWithImpl<$Res>
    implements _$WhitelistEntryCopyWith<$Res> {
  __$WhitelistEntryCopyWithImpl(this._self, this._then);

  final _WhitelistEntry _self;
  final $Res Function(_WhitelistEntry) _then;

/// Create a copy of WhitelistEntry
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? value = null,Object? type = null,Object? createdAt = null,Object? reason = freezed,Object? expiresAt = freezed,}) {
  return _then(_WhitelistEntry(
value: null == value ? _self.value : value // ignore: cast_nullable_to_non_nullable
as String,type: null == type ? _self.type : type // ignore: cast_nullable_to_non_nullable
as WhitelistEntryType,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as DateTime,reason: freezed == reason ? _self.reason : reason // ignore: cast_nullable_to_non_nullable
as String?,expiresAt: freezed == expiresAt ? _self.expiresAt : expiresAt // ignore: cast_nullable_to_non_nullable
as DateTime?,
  ));
}


}

// dart format on
